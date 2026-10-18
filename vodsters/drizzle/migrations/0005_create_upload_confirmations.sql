CREATE TABLE public.upload_confirmations (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  text_version text NOT NULL
);
GRANT SELECT, INSERT ON public.upload_confirmations TO authenticated;
GRANT ALL ON public.upload_confirmations TO service_role;
ALTER TABLE public.upload_confirmations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own upload confirmation" ON public.upload_confirmations
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own upload confirmation" ON public.upload_confirmations
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);