-- New R2 uploads do not have a Cloudflare Stream UID. Keep the legacy column
-- available for any remaining Stream migration data, but allow it to be NULL.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'podcasts'
      AND column_name = 'cloudflare_uid'
  ) THEN
    ALTER TABLE public.podcasts
      ALTER COLUMN cloudflare_uid DROP NOT NULL;
  END IF;
END;
$$;
