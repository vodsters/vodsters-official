-- Public uploads are published as soon as their original is saved to R2.
-- Keep `status` as the processor's internal queue state, while allowing public
-- queries to display and play them from the original during processing.

DROP POLICY IF EXISTS "Anyone can view listed ready podcasts" ON public.podcasts;

CREATE POLICY "Anyone can view listed podcasts"
  ON public.podcasts
  FOR SELECT
  TO authenticated, anon
  USING (
    status IN ('ready', 'processing')
    AND visibility IN ('Public', 'Unlisted')
  );

DROP POLICY IF EXISTS "Anyone can read comments on public ready podcasts" ON public.podcast_comments;

CREATE POLICY "Anyone can read comments on public listed podcasts"
  ON public.podcast_comments
  FOR SELECT
  TO authenticated, anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.podcasts AS p
      WHERE p.id = podcast_comments.podcast_id
        AND p.status IN ('ready', 'processing')
        AND p.visibility = 'Public'
    )
  );

DROP POLICY IF EXISTS "Vote counts readable for visible podcasts" ON public.podcast_vote_counts;

CREATE POLICY "Vote counts readable for visible podcasts"
  ON public.podcast_vote_counts
  FOR SELECT
  TO authenticated, anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.podcasts AS p
      WHERE p.id = podcast_vote_counts.podcast_id
        AND (
          (p.status IN ('ready', 'processing') AND p.visibility IN ('Public', 'Unlisted'))
          OR p.user_id = auth.uid()
        )
    )
  );
