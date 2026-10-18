CREATE TABLE public.subscriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  subscriber_id UUID NOT NULL,
  creator_id UUID NOT NULL,
  channel_name TEXT,
  channel_avatar TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (subscriber_id, creator_id)
);
GRANT SELECT, INSERT, DELETE ON public.subscriptions TO authenticated;
GRANT SELECT ON public.subscriptions TO anon;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own subscriptions" ON public.subscriptions FOR SELECT TO authenticated USING (auth.uid() = subscriber_id);
CREATE POLICY "Anyone can count subscribers" ON public.subscriptions FOR SELECT TO anon USING (true);
CREATE POLICY "Users can subscribe" ON public.subscriptions FOR INSERT TO authenticated WITH CHECK (auth.uid() = subscriber_id);
CREATE POLICY "Users can unsubscribe" ON public.subscriptions FOR DELETE TO authenticated USING (auth.uid() = subscriber_id);
CREATE INDEX subscriptions_creator_idx ON public.subscriptions (creator_id);
CREATE INDEX subscriptions_subscriber_idx ON public.subscriptions (subscriber_id, created_at DESC);