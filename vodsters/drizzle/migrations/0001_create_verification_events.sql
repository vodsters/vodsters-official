CREATE TYPE public.verification_event_kind AS ENUM ('gate_opened', 'session_started', 'decision_approved', 'decision_rejected', 'decision_needs_review');

CREATE TABLE public.verification_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind public.verification_event_kind NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.verification_events TO authenticated;
GRANT ALL ON public.verification_events TO service_role;

ALTER TABLE public.verification_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read verification events"
  ON public.verification_events
  FOR SELECT
  TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX verification_events_created_at_idx ON public.verification_events (created_at);
CREATE INDEX verification_events_kind_created_at_idx ON public.verification_events (kind, created_at);
CREATE INDEX verification_events_user_kind_idx ON public.verification_events (user_id, kind);