CREATE TABLE public.channel_profiles (
  user_id uuid PRIMARY KEY,
  display_name text NOT NULL,
  handle text NOT NULL,
  description text,
  link_1 text,
  link_2 text,
  link_3 text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.channel_profiles TO anon;
GRANT SELECT, INSERT, UPDATE ON public.channel_profiles TO authenticated;
GRANT ALL ON public.channel_profiles TO service_role;

ALTER TABLE public.channel_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view channel profiles"
ON public.channel_profiles FOR SELECT
TO anon, authenticated
USING (true);

CREATE POLICY "Users can create their own channel profile"
ON public.channel_profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own channel profile"
ON public.channel_profiles FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE UNIQUE INDEX channel_profiles_handle_lower_key
ON public.channel_profiles (lower(handle));

CREATE TRIGGER update_channel_profiles_updated_at
BEFORE UPDATE ON public.channel_profiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Backfill existing creators with a handle derived from their channel name
INSERT INTO public.channel_profiles (user_id, display_name, handle)
SELECT
  s.user_id,
  s.name,
  s.base || CASE WHEN s.rn = 1 THEN '' ELSE s.rn::text END
FROM (
  SELECT
    p.user_id,
    COALESCE(NULLIF(p.channel_name, ''), 'creator') AS name,
    COALESCE(
      NULLIF(lower(regexp_replace(COALESCE(p.channel_name, ''), '[^a-zA-Z0-9]', '', 'g')), ''),
      'creator'
    ) AS base,
    row_number() OVER (
      PARTITION BY COALESCE(
        NULLIF(lower(regexp_replace(COALESCE(p.channel_name, ''), '[^a-zA-Z0-9]', '', 'g')), ''),
        'creator'
      )
      ORDER BY p.user_id
    ) AS rn
  FROM (
    SELECT DISTINCT ON (user_id) user_id, channel_name
    FROM public.podcasts
    ORDER BY user_id, created_at DESC
  ) p
) s
ON CONFLICT (user_id) DO NOTHING;