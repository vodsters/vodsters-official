ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS notify text NOT NULL DEFAULT 'all';
ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_notify_check CHECK (notify IN ('all','none'));
GRANT UPDATE (notify) ON public.subscriptions TO authenticated;
CREATE POLICY "Subscribers can update their own subscription"
  ON public.subscriptions FOR UPDATE TO authenticated
  USING (auth.uid() = subscriber_id) WITH CHECK (auth.uid() = subscriber_id);
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'new_video';