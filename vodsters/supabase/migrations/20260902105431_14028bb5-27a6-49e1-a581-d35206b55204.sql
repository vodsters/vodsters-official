ALTER TABLE public.podcast_views ADD COLUMN IF NOT EXISTS visitor_id text;
ALTER TABLE public.podcast_views ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.podcast_views
  ADD CONSTRAINT podcast_views_identity_check
  CHECK ((user_id IS NOT NULL AND visitor_id IS NULL) OR (user_id IS NULL AND visitor_id IS NOT NULL));

CREATE UNIQUE INDEX IF NOT EXISTS podcast_views_visitor_unique
  ON public.podcast_views (podcast_id, visitor_id)
  WHERE visitor_id IS NOT NULL;

GRANT INSERT ON public.podcast_views TO anon;

CREATE POLICY "Anonymous visitors can record their own view"
  ON public.podcast_views FOR INSERT TO anon
  WITH CHECK (user_id IS NULL AND visitor_id IS NOT NULL AND length(visitor_id) BETWEEN 8 AND 64);