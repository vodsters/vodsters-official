-- channel_profiles is intentionally public (channel pages), but the grants were
-- wider than the app needs. Narrow them to exactly what the public UI reads.

-- 1. Drop the unused third link from public readability. It is never rendered
--    and holds no data; leaving it readable exposes a field creators may treat
--    as private.
REVOKE SELECT (link_3) ON public.channel_profiles FROM anon, authenticated;

-- 2. Remove write/maintenance grants that no policy backs. TRUNCATE in
--    particular is NOT filtered by row-level security, so an anon-key caller
--    holding it could wipe the table despite the policies.
REVOKE TRUNCATE, DELETE, TRIGGER, REFERENCES, MAINTAIN ON public.channel_profiles FROM anon;
REVOKE TRUNCATE, DELETE, TRIGGER, REFERENCES, MAINTAIN ON public.channel_profiles FROM authenticated;

-- 3. Anonymous callers never create or edit profiles; only signed-in owners do,
--    which the existing owner-scoped policies already enforce.
REVOKE INSERT, UPDATE ON public.channel_profiles FROM anon;

-- 4. Confirm the intended surface remains in place.
GRANT SELECT (
  user_id, display_name, handle, description,
  link_1, link_2, avatar_url, banner_url,
  created_at, updated_at
) ON public.channel_profiles TO anon, authenticated;
GRANT INSERT, UPDATE ON public.channel_profiles TO authenticated;
GRANT ALL ON public.channel_profiles TO service_role;