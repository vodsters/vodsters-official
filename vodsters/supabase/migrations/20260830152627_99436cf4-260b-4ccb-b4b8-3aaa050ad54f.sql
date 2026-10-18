-- 1) Aggregate vote counts table (public-safe)
CREATE TABLE IF NOT EXISTS public.podcast_vote_counts (
  podcast_id uuid PRIMARY KEY REFERENCES public.podcasts(id) ON DELETE CASCADE,
  likes integer NOT NULL DEFAULT 0,
  dislikes integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.podcast_vote_counts TO anon;
GRANT SELECT ON public.podcast_vote_counts TO authenticated;
GRANT ALL ON public.podcast_vote_counts TO service_role;

ALTER TABLE public.podcast_vote_counts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read vote counts" ON public.podcast_vote_counts;
CREATE POLICY "Anyone can read vote counts"
  ON public.podcast_vote_counts FOR SELECT
  TO anon, authenticated
  USING (true);

-- 2) Keep counts in sync
CREATE OR REPLACE FUNCTION public.sync_podcast_vote_counts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target uuid;
BEGIN
  target := COALESCE(NEW.podcast_id, OLD.podcast_id);

  INSERT INTO public.podcast_vote_counts (podcast_id, likes, dislikes, updated_at)
  SELECT target,
         COUNT(*) FILTER (WHERE v.value = 'like'),
         COUNT(*) FILTER (WHERE v.value = 'dislike'),
         now()
  FROM public.podcast_votes v
  WHERE v.podcast_id = target
  ON CONFLICT (podcast_id) DO UPDATE
    SET likes = EXCLUDED.likes,
        dislikes = EXCLUDED.dislikes,
        updated_at = now();

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_podcast_vote_counts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS podcast_votes_count_sync ON public.podcast_votes;
CREATE TRIGGER podcast_votes_count_sync
AFTER INSERT OR UPDATE OR DELETE ON public.podcast_votes
FOR EACH ROW EXECUTE FUNCTION public.sync_podcast_vote_counts();

-- Backfill
INSERT INTO public.podcast_vote_counts (podcast_id, likes, dislikes, updated_at)
SELECT v.podcast_id,
       COUNT(*) FILTER (WHERE v.value = 'like'),
       COUNT(*) FILTER (WHERE v.value = 'dislike'),
       now()
FROM public.podcast_votes v
GROUP BY v.podcast_id
ON CONFLICT (podcast_id) DO UPDATE
  SET likes = EXCLUDED.likes, dislikes = EXCLUDED.dislikes, updated_at = now();

-- 3) Lock down raw vote rows
DROP POLICY IF EXISTS "Anyone can read votes" ON public.podcast_votes;
DROP POLICY IF EXISTS "Users can read their own vote" ON public.podcast_votes;
CREATE POLICY "Users can read their own vote"
  ON public.podcast_votes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

REVOKE SELECT, INSERT, UPDATE, DELETE ON public.podcast_votes FROM anon;

-- 4) Notifications: no client-side inserts (created only by SECURITY DEFINER trigger)
REVOKE INSERT ON public.notifications FROM anon, authenticated;