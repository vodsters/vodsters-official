CREATE TABLE public.podcast_views (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  podcast_id uuid NOT NULL REFERENCES public.podcasts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (podcast_id, user_id)
);

GRANT SELECT, INSERT ON public.podcast_views TO authenticated;
GRANT ALL ON public.podcast_views TO service_role;

ALTER TABLE public.podcast_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can record their own view"
  ON public.podcast_views FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read their own views"
  ON public.podcast_views FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX idx_podcast_views_podcast ON public.podcast_views (podcast_id);

CREATE OR REPLACE FUNCTION public.increment_podcast_views()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.podcasts
  SET views = views + 1
  WHERE id = NEW.podcast_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER podcast_views_increment
AFTER INSERT ON public.podcast_views
FOR EACH ROW EXECUTE FUNCTION public.increment_podcast_views();

UPDATE public.podcasts SET views = 0;