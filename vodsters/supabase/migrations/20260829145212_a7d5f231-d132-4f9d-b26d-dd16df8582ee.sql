ALTER TABLE public.podcast_views
  ADD COLUMN IF NOT EXISTS last_watched_at timestamptz NOT NULL DEFAULT now();

UPDATE public.podcast_views SET last_watched_at = created_at WHERE last_watched_at < created_at;

CREATE INDEX IF NOT EXISTS podcast_views_user_last_watched_idx
  ON public.podcast_views (user_id, last_watched_at DESC);

GRANT UPDATE ON public.podcast_views TO authenticated;

CREATE POLICY "Users can refresh their own view timestamp"
  ON public.podcast_views FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);