-- Keep one view-history row per account and podcast. The insert trigger increments
-- podcasts.views, so remove any legacy duplicate rows and subtract those duplicate
-- increments before enforcing uniqueness.
WITH ranked AS (
  SELECT
    id,
    podcast_id,
    row_number() OVER (
      PARTITION BY podcast_id, user_id
      ORDER BY last_watched_at DESC, created_at ASC, id ASC
    ) AS row_number
  FROM public.podcast_views
  WHERE user_id IS NOT NULL
), deleted AS (
  DELETE FROM public.podcast_views AS views
  USING ranked
  WHERE views.id = ranked.id
    AND ranked.row_number > 1
  RETURNING views.podcast_id
), removed_counts AS (
  SELECT podcast_id, count(*)::integer AS duplicate_count
  FROM deleted
  GROUP BY podcast_id
)
UPDATE public.podcasts AS podcasts
SET views = GREATEST(COALESCE(podcasts.views, 0) - removed_counts.duplicate_count, 0)
FROM removed_counts
WHERE podcasts.id = removed_counts.podcast_id;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint AS constraint_row
    WHERE constraint_row.conrelid = 'public.podcast_views'::regclass
      AND constraint_row.contype = 'u'
      AND (
        SELECT array_agg(attribute_row.attname::text ORDER BY key_column.ordinality)
        FROM unnest(constraint_row.conkey) WITH ORDINALITY AS key_column(attnum, ordinality)
        JOIN pg_attribute AS attribute_row
          ON attribute_row.attrelid = constraint_row.conrelid
         AND attribute_row.attnum = key_column.attnum
      ) = ARRAY['podcast_id', 'user_id']::text[]
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS podcast_views_one_per_account_idx
      ON public.podcast_views (podcast_id, user_id)
      WHERE user_id IS NOT NULL;
  END IF;
END;
$$;
