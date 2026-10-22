-- A ready row without a playback key is not ready to play. Move unclaimed
-- rows back into the processing queue and terminally fail exhausted jobs.
UPDATE public.podcasts
SET status = 'error',
    processing_error = COALESCE(processing_error, 'Processing failed after the maximum number of attempts.'),
    processing_worker_id = NULL,
    processing_claimed_at = NULL
WHERE status = 'ready'
  AND r2_original_key IS NOT NULL
  AND r2_playback_key IS NULL
  AND processing_attempts >= 5
  AND (
    processing_worker_id IS NULL
    OR processing_claimed_at IS NULL
    OR processing_claimed_at < now() - interval '12 hours'
  );

UPDATE public.podcasts
SET status = 'processing',
    processing_claimed_at = CASE
      WHEN processing_worker_id IS NULL THEN NULL
      ELSE processing_claimed_at
    END
WHERE status = 'ready'
  AND r2_original_key IS NOT NULL
  AND r2_playback_key IS NULL
  AND (
    processing_attempts < 5
    OR processing_worker_id IS NOT NULL
  );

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
  SET status = 'processing',
      processing_worker_id = $1,
      processing_claimed_at = now(),
      processing_attempts = processing_attempts + 1,
      processing_error = NULL
  FROM candidate
  WHERE p.id = candidate.id
  RETURNING p.*;
$$;
