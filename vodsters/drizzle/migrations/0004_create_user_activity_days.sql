CREATE TABLE public.user_activity_days (
  user_id uuid NOT NULL,
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  PRIMARY KEY (user_id, day)
);
GRANT SELECT ON public.user_activity_days TO authenticated;
GRANT ALL ON public.user_activity_days TO service_role;
ALTER TABLE public.user_activity_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read activity days" ON public.user_activity_days
  FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'admin'));
CREATE INDEX user_activity_days_day_idx ON public.user_activity_days (day);