DROP POLICY IF EXISTS "Vote counts readable for visible podcasts" ON public.podcast_vote_counts;
CREATE POLICY "Vote counts readable for visible podcasts"
ON public.podcast_vote_counts
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.podcasts p
    WHERE p.id = podcast_vote_counts.podcast_id
      AND (
        (p.status = 'ready' AND p.visibility = ANY (ARRAY['Public'::text, 'Unlisted'::text]))
        OR p.user_id = auth.uid()
      )
  )
);
CREATE POLICY "Admins can read all vote counts"
ON public.podcast_vote_counts
FOR SELECT
TO authenticated
USING (private.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Subscriber counts readable for existing channels" ON public.subscriber_counts;
CREATE POLICY "Subscriber counts readable for existing channels"
ON public.subscriber_counts
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.channel_profiles cp
    WHERE cp.user_id = subscriber_counts.creator_id
  )
  OR auth.uid() = subscriber_counts.creator_id
);
CREATE POLICY "Admins can read all subscriber counts"
ON public.subscriber_counts
FOR SELECT
TO authenticated
USING (private.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Badges readable for existing channels" ON public.user_badges;
CREATE POLICY "Badges readable for existing channels"
ON public.user_badges
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.channel_profiles cp
    WHERE cp.user_id = user_badges.user_id
  )
  OR auth.uid() = user_badges.user_id
);
CREATE POLICY "Admins can read all badges"
ON public.user_badges
FOR SELECT
TO authenticated
USING (private.has_role(auth.uid(), 'admin'::app_role));
