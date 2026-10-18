DO $$ BEGIN
  CREATE TYPE public.vote_value AS ENUM ('like', 'dislike');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE public.podcast_votes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  podcast_id uuid NOT NULL REFERENCES public.podcasts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  value public.vote_value NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (podcast_id, user_id)
);

CREATE INDEX podcast_votes_podcast_id_idx ON public.podcast_votes (podcast_id);

GRANT SELECT ON public.podcast_votes TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.podcast_votes TO authenticated;
GRANT ALL ON public.podcast_votes TO service_role;

ALTER TABLE public.podcast_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read votes" ON public.podcast_votes
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Users can insert their own vote" ON public.podcast_votes
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own vote" ON public.podcast_votes
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own vote" ON public.podcast_votes
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER update_podcast_votes_updated_at
  BEFORE UPDATE ON public.podcast_votes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();