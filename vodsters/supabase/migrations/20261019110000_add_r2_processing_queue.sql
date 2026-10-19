-- The Hetzner processor claims jobs atomically so multiple processes can run
-- without transcoding the same upload at the same time.
ALTER TABLE public.podcasts
  ADD COLUMN processing_worker_id TEXT,
  ADD COLUMN processing_claimed_at TIMESTAMPTZ,
  ADD COLUMN processing_attempts INTEGER NOT NULL DEFAULT 0;

CREATE INDEX podcasts_r2_processing_queue_idx
  ON public.podcasts (created_at)
  WHERE status IN ('processing', 'ready')
    AND r2_original_key IS NOT NULL
    AND (status <> 'ready' OR r2_playback_key IS NULL);

CREATE OR REPLACE FUNCTION public.claim_r2_processing_job(worker_id TEXT)
RETURNS SETOF public.podcasts
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.podcasts
  SET status = 'error',
      processing_error = 'Processing worker stopped repeatedly; upload the video again.',
      processing_worker_id = NULL,
      processing_claimed_at = NULL
  WHERE status = 'processing'
    AND r2_original_key IS NOT NULL
    AND processing_attempts >= 5
    AND processing_claimed_at < now() - interval '12 hours';

  WITH candidate AS (
    SELECT id
    FROM public.podcasts
    WHERE status IN ('processing', 'ready')
      AND r2_original_key IS NOT NULL
      AND (status <> 'ready' OR r2_playback_key IS NULL)
      AND processing_attempts < 5
      AND (
        processing_claimed_at IS NULL
        OR processing_claimed_at < now() - CASE
          WHEN processing_error IS NOT NULL THEN interval '5 minutes'
          ELSE interval '12 hours'
        END
      )
    ORDER BY created_at
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  )
  UPDATE public.podcasts AS p
  SET processing_worker_id = $1,
      processing_claimed_at = now(),
      processing_attempts = processing_attempts + 1,
      processing_error = NULL
  FROM candidate
  WHERE p.id = candidate.id
  RETURNING p.*;
$$;

CREATE OR REPLACE FUNCTION public.heartbeat_r2_processing_job(podcast_id UUID, worker_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.podcasts
  SET processing_claimed_at = now()
  WHERE id = podcast_id
    AND status IN ('processing', 'ready')
    AND processing_worker_id = worker_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_r2_processing_job(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.heartbeat_r2_processing_job(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_r2_processing_job(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.heartbeat_r2_processing_job(UUID, TEXT) TO service_role;
