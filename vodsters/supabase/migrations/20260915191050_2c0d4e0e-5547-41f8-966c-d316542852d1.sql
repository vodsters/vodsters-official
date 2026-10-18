ALTER TABLE public.channel_profiles DROP COLUMN IF EXISTS link_3;

GRANT SELECT ON public.channel_profiles TO anon, authenticated;
GRANT INSERT, UPDATE ON public.channel_profiles TO authenticated;
GRANT ALL ON public.channel_profiles TO service_role;