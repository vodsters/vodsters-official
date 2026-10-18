-- R2-only video metadata. Existing rows can remain in the development database
-- during the cutover, but the application will no longer create Stream rows.
ALTER TABLE public.podcasts
  ADD COLUMN r2_original_key TEXT,
  ADD COLUMN r2_playback_key TEXT,
  ADD COLUMN r2_media_prefix TEXT,
  ADD COLUMN r2_thumbnail_key TEXT,
  ADD COLUMN source_size_bytes BIGINT,
  ADD COLUMN processing_error TEXT;

-- This branch is switching fully to R2; Stream IDs and customer subdomains are
-- no longer part of the podcast model.
DROP INDEX IF EXISTS public.podcasts_cloudflare_uid_idx;
ALTER TABLE public.podcasts
  DROP COLUMN cloudflare_uid,
  DROP COLUMN customer_subdomain;

ALTER TABLE public.podcasts
  ADD CONSTRAINT podcasts_r2_object_keys_check
    CHECK (
      (r2_original_key IS NULL OR r2_original_key LIKE user_id::TEXT || '/%')
      AND (r2_playback_key IS NULL OR r2_playback_key LIKE user_id::TEXT || '/%')
      AND (r2_media_prefix IS NULL OR r2_media_prefix LIKE user_id::TEXT || '/%')
      AND (r2_thumbnail_key IS NULL OR r2_thumbnail_key LIKE user_id::TEXT || '/%')
    ),
  ADD CONSTRAINT podcasts_source_size_bytes_check
    CHECK (source_size_bytes IS NULL OR source_size_bytes > 0);

CREATE UNIQUE INDEX podcasts_r2_original_key_idx
  ON public.podcasts (r2_original_key)
  WHERE r2_original_key IS NOT NULL;

COMMENT ON COLUMN public.podcasts.r2_original_key IS
  'Private source video object key in the vodsters-originals R2 bucket.';
COMMENT ON COLUMN public.podcasts.r2_playback_key IS
  'HLS master playlist object key in the vodsters-media R2 bucket after transcoding.';
COMMENT ON COLUMN public.podcasts.r2_media_prefix IS
  'Prefix for all transcoded HLS objects in the vodsters-media R2 bucket.';
COMMENT ON COLUMN public.podcasts.r2_thumbnail_key IS
  'Generated video thumbnail object key in the vodsters-media R2 bucket.';
