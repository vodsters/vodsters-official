ALTER TABLE public.channel_profiles
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS banner_url text;

CREATE POLICY "Owners can upload their channel images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'channel-images' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Owners can update their channel images"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'channel-images' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'channel-images' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Owners can delete their channel images"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'channel-images' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Owners can read their channel images"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'channel-images' AND (storage.foldername(name))[1] = auth.uid()::text);