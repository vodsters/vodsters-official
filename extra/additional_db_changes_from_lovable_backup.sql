---Additional changes (not included in .backup) to correctly restore the db as it was in lovable
---Important: to be applied after running restore.sh!

-- channel_profiles: original = anon read-only, authenticated read/insert/update
REVOKE ALL ON public.channel_profiles FROM anon, authenticated;
GRANT SELECT ON public.channel_profiles TO anon;
GRANT SELECT, INSERT, UPDATE ON public.channel_profiles TO authenticated;

-- notifications: original = no INSERT for anon/authenticated (only the trigger creates them)
REVOKE INSERT ON public.notifications FROM anon, authenticated;

-- podcast_views: original = anon can only INSERT (plus TRUNCATE, REFERENCES, TRIGGER)
REVOKE SELECT, UPDATE, DELETE ON public.podcast_views FROM anon;

-- podcast_votes: original = anon has no read/write
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.podcast_votes FROM anon;

-- subscriptions: original = anon has no SELECT
REVOKE SELECT ON public.subscriptions FROM anon;

--------------------

-- ========================================================
-- 1. CLEAN UP: DROP OLD POLICIES TO PREVENT DUPLICATES
-- ========================================================
DROP POLICY IF EXISTS "Owners can read their channel images" ON storage.objects;
DROP POLICY IF EXISTS "Owners can upload their channel images" ON storage.objects;
DROP POLICY IF EXISTS "Owners can update their channel images" ON storage.objects;
DROP POLICY IF EXISTS "Owners can delete their channel images" ON storage.objects;

DROP POLICY IF EXISTS "Users can read their own thumbnails" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own thumbnails" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own thumbnails" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own thumbnails" ON storage.objects;


-- ========================================================
-- 2. POLICIES FOR THE "channel-images" BUCKET
-- ========================================================

-- Public Read: Anyone can view any channel image
CREATE POLICY "Anyone can read channel images"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'channel-images');

-- Owner Insert: Only logged-in users can upload to a folder matching their UID
CREATE POLICY "Owners can upload their channel images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'channel-images' AND (storage.foldername(name))[1] = (auth.uid())::text);

-- Owner Update: Only logged-in owners can overwrite their channel images
CREATE POLICY "Owners can update their channel images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'channel-images' AND (storage.foldername(name))[1] = (auth.uid())::text)
  WITH CHECK (bucket_id = 'channel-images' AND (storage.foldername(name))[1] = (auth.uid())::text);

-- Owner Delete: Only logged-in owners can delete their channel images
CREATE POLICY "Owners can delete their channel images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'channel-images' AND (storage.foldername(name))[1] = (auth.uid())::text);


-- ========================================================
-- 3. POLICIES FOR THE "thumbnails" BUCKET
-- ========================================================

-- Public Read: Anyone can view any thumbnail
CREATE POLICY "Anyone can read thumbnails"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'thumbnails');

-- Owner Insert: Only logged-in users can upload to a folder matching their UID
CREATE POLICY "Users can upload their own thumbnails"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'thumbnails' AND (storage.foldername(name))[1] = (auth.uid())::text);

-- Owner Update: Only logged-in owners can overwrite their thumbnails
CREATE POLICY "Users can update their own thumbnails"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'thumbnails' AND (storage.foldername(name))[1] = (auth.uid())::text)
  WITH CHECK (bucket_id = 'thumbnails' AND (storage.foldername(name))[1] = (auth.uid())::text);

-- Owner Delete: Only logged-in owners can delete their thumbnails
CREATE POLICY "Users can delete their own thumbnails"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'thumbnails' AND (storage.foldername(name))[1] = (auth.uid())::text);
