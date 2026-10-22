-- R2 metadata is added ahead of the Stream-to-R2 backfill. Keep Stream columns
-- and playback state during the rolling migration; remove them only in the
-- explicit finalization migration after every video has an R2 rendition.
ALTER TABLE public.podcasts
  ADD COLUMN r2_original_key TEXT,
  ADD COLUMN r2_playback_key TEXT,
  ADD COLUMN r2_media_prefix TEXT,
  ADD COLUMN r2_thumbnail_key TEXT,
  ADD COLUMN source_size_bytes BIGINT,
  ADD COLUMN processing_error TEXT;

ALTER TABLE public.podcasts
  ADD CONSTRAINT podcasts_r2_object_keys_check
    CHECK (
      (r2_original_key IS NULL OR r2_original_key LIKE user_id::TEXT || '/%')
      AND (r2_playback_key IS NULL OR r2_playback_key LIKE user_id::TEXT || '/%')
      AND (r2_media_prefix IS NULL OR r2_media_prefix LIKE user_id::TEXT || '/%')
      AND (r2_thumbnail_key IS NULL OR r2_thumbnail_key LIKE user_id::TEXT || '/%')
      AND (r2_media_prefix IS NULL OR r2_playback_key IS NULL OR r2_playback_key LIKE r2_media_prefix || '%')
      AND (r2_media_prefix IS NULL OR r2_thumbnail_key IS NULL OR r2_thumbnail_key LIKE r2_media_prefix || '%')
    ),
  ADD CONSTRAINT podcasts_source_size_bytes_check
    CHECK (source_size_bytes IS NULL OR source_size_bytes > 0),
  ADD CONSTRAINT podcasts_r2_ready_fields_check
    CHECK (status <> 'ready' OR cloudflare_uid IS NOT NULL OR (
      r2_original_key IS NOT NULL
      AND r2_playback_key IS NOT NULL
      AND r2_media_prefix IS NOT NULL
      AND r2_thumbnail_key IS NOT NULL
    ));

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

COMMENT ON COLUMN public.podcasts.cloudflare_uid IS
  'Retained temporarily for the incremental Stream-to-R2 video migration; removed by the finalization migration.';
