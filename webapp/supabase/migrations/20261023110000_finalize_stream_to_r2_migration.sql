-- Apply after stream_to_r2_videos_migration_tool reports no pending videos.
-- Videos with an R2 original but no HLS playback key can remain in `processing`;
-- Hetzner will create their playback keys after Stream metadata is removed.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.podcasts
    WHERE cloudflare_uid IS NOT NULL
      AND r2_original_key IS NULL
  ) THEN
    RAISE EXCEPTION
      'Cannot finalize Stream removal: some Stream videos have not been copied to R2 originals';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.podcasts
    WHERE status = 'ready'
      AND (
        r2_original_key IS NULL
        OR r2_playback_key IS NULL
        OR r2_media_prefix IS NULL
      )
  ) THEN
    RAISE EXCEPTION
      'Cannot finalize Stream removal: some ready videos are missing required R2 keys';
  END IF;
END;
$$;

ALTER TABLE public.podcasts
  DROP CONSTRAINT IF EXISTS podcasts_r2_ready_fields_check;

ALTER TABLE public.podcasts
  ADD CONSTRAINT podcasts_r2_ready_fields_check
    CHECK (
      status <> 'ready'
      OR (
        r2_original_key IS NOT NULL
        AND r2_playback_key IS NOT NULL
        AND r2_media_prefix IS NOT NULL
      )
    );

DROP INDEX IF EXISTS public.podcasts_cloudflare_uid_idx;

ALTER TABLE public.podcasts
  DROP COLUMN cloudflare_uid,
  DROP COLUMN customer_subdomain;
