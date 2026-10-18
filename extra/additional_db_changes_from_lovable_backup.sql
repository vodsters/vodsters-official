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

-- channel-images
create policy "Owners can read their channel images"
  on storage.objects for select to authenticated
  using (bucket_id = 'channel-images' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "Owners can upload their channel images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'channel-images' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "Owners can update their channel images"
  on storage.objects for update to authenticated
  using (bucket_id = 'channel-images' and (storage.foldername(name))[1] = (auth.uid())::text)
  with check (bucket_id = 'channel-images' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "Owners can delete their channel images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'channel-images' and (storage.foldername(name))[1] = (auth.uid())::text);

-- thumbnails (same four, different bucket id)
create policy "Users can read their own thumbnails"
  on storage.objects for select to authenticated
  using (bucket_id = 'thumbnails' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "Users can upload their own thumbnails"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'thumbnails' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "Users can update their own thumbnails"
  on storage.objects for update to authenticated
  using (bucket_id = 'thumbnails' and (storage.foldername(name))[1] = (auth.uid())::text)
  with check (bucket_id = 'thumbnails' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "Users can delete their own thumbnails"
  on storage.objects for delete to authenticated
  using (bucket_id = 'thumbnails' and (storage.foldername(name))[1] = (auth.uid())::text);