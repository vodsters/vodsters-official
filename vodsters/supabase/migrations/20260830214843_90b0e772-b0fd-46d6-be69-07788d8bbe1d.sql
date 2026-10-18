CREATE TYPE public.badge_kind AS ENUM ('founder', 'verified');

CREATE TABLE public.user_badges (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  badge public.badge_kind NOT NULL,
  granted_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (user_id, badge)
);

CREATE INDEX user_badges_user_id_idx ON public.user_badges (user_id);

GRANT SELECT ON public.user_badges TO anon;
GRANT SELECT ON public.user_badges TO authenticated;
GRANT ALL ON public.user_badges TO service_role;

ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view badges" ON public.user_badges
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins can grant badges" ON public.user_badges
  FOR INSERT TO authenticated WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can remove badges" ON public.user_badges
  FOR DELETE TO authenticated USING (private.has_role(auth.uid(), 'admin'::app_role));