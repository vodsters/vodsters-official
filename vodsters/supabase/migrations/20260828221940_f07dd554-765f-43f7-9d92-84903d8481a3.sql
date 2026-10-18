CREATE TABLE public.podcasts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'Entertainment',
  cloudflare_uid TEXT NOT NULL,
  customer_subdomain TEXT,
  thumbnail_url TEXT,
  duration_seconds NUMERIC,
  visibility TEXT NOT NULL DEFAULT 'Public',
  status TEXT NOT NULL DEFAULT 'processing',
  views INTEGER NOT NULL DEFAULT 0,
  channel_name TEXT,
  channel_avatar TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT podcasts_visibility_check CHECK (visibility IN ('Public','Unlisted','Private')),
  CONSTRAINT podcasts_status_check CHECK (status IN ('uploading','processing','ready','error'))
);

CREATE INDEX podcasts_user_id_created_at_idx ON public.podcasts (user_id, created_at DESC);
CREATE UNIQUE INDEX podcasts_cloudflare_uid_idx ON public.podcasts (cloudflare_uid);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.podcasts TO authenticated;
GRANT SELECT ON public.podcasts TO anon;
GRANT ALL ON public.podcasts TO service_role;

ALTER TABLE public.podcasts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view listed ready podcasts"
  ON public.podcasts FOR SELECT
  TO anon, authenticated
  USING (status = 'ready' AND visibility IN ('Public','Unlisted'));

CREATE POLICY "Users can view their own podcasts"
  ON public.podcasts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own podcasts"
  ON public.podcasts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own podcasts"
  ON public.podcasts FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own podcasts"
  ON public.podcasts FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_podcasts_updated_at
BEFORE UPDATE ON public.podcasts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();