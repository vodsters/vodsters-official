-- 1. channel_profiles: explicit column-level public read
REVOKE SELECT ON public.channel_profiles FROM anon, authenticated;
GRANT SELECT (user_id, display_name, handle, description, link_1, link_2, link_3, avatar_url, banner_url, created_at, updated_at)
  ON public.channel_profiles TO anon, authenticated;
GRANT INSERT, UPDATE ON public.channel_profiles TO authenticated;
GRANT ALL ON public.channel_profiles TO service_role;

-- 2. podcast_views: scope refresh strictly to authenticated owners
DROP POLICY IF EXISTS "Users can refresh their own view timestamp" ON public.podcast_views;
CREATE POLICY "Users can refresh their own view timestamp"
  ON public.podcast_views FOR UPDATE TO authenticated
  USING (user_id IS NOT NULL AND auth.uid() = user_id)
  WITH CHECK (user_id IS NOT NULL AND auth.uid() = user_id);

REVOKE SELECT, UPDATE, DELETE ON public.podcast_views FROM anon;
GRANT INSERT ON public.podcast_views TO anon;