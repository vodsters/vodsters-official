-- IMPORTANT!!!!!!!!! Apply only after stream_to_r2_videos_migration_tool reports no pending
-- videos and all R2 processing jobs have completed successfully.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.podcasts
    WHERE cloudflare_uid IS NOT NULL AND r2_playback_key IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot finalize Stream removal: some Stream videos have no R2 playback key';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.podcasts
    WHERE status = 'ready'
      AND (r2_original_key IS NULL OR r2_playback_key IS NULL OR r2_media_prefix IS NULL OR r2_thumbnail_key IS NULL)
  ) THEN
    RAISE EXCEPTION 'Cannot finalize Stream removal: some ready videos are missing required R2 keys';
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
        AND r2_thumbnail_key IS NOT NULL
      )
    );

DROP INDEX IF EXISTS public.podcasts_cloudflare_uid_idx;
ALTER TABLE public.podcasts
  DROP COLUMN cloudflare_uid,
  DROP COLUMN customer_subdomain;
