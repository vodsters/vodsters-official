-- Verification status lifecycle for creators
CREATE TYPE public.verification_status AS ENUM (
  'not_started', 'pending', 'approved', 'rejected',
  'needs_review', 'expired', 'identity_banned', 'exempt'
);

CREATE TABLE public.creator_verification (
  user_id uuid PRIMARY KEY,
  status public.verification_status NOT NULL DEFAULT 'not_started',
  attempts integer NOT NULL DEFAULT 0,
  didit_session_id text,
  didit_user_uuid text,
  session_started_at timestamptz,
  last_decision_reason text,
  consent_at timestamptz,
  consent_version text,
  upload_blocked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX creator_verification_status_idx ON public.creator_verification (status);
CREATE INDEX creator_verification_session_idx ON public.creator_verification (didit_session_id);

GRANT SELECT ON public.creator_verification TO authenticated;
GRANT ALL ON public.creator_verification TO service_role;

ALTER TABLE public.creator_verification ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own verification"
  ON public.creator_verification FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can read all verifications"
  ON public.creator_verification FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_creator_verification_updated_at
  BEFORE UPDATE ON public.creator_verification
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Identity bans: intentionally survive account deletion (no FK to auth.users)
CREATE TABLE public.identity_bans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  didit_session_id text,
  didit_blocklist_entry_id text,
  ban_number integer NOT NULL DEFAULT 1,
  banned_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  lifted_at timestamptz,
  created_by uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX identity_bans_user_idx ON public.identity_bans (user_id);
CREATE INDEX identity_bans_active_expiry_idx ON public.identity_bans (expires_at) WHERE lifted_at IS NULL;

GRANT SELECT ON public.identity_bans TO authenticated;
GRANT ALL ON public.identity_bans TO service_role;

ALTER TABLE public.identity_bans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read identity bans"
  ON public.identity_bans FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role));

-- Webhook idempotency ledger
CREATE TABLE public.didit_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL UNIQUE,
  session_id text,
  status text,
  environment text,
  received_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.didit_webhook_events TO service_role;
ALTER TABLE public.didit_webhook_events ENABLE ROW LEVEL SECURITY;

-- Founding creators are exempt from verification
INSERT INTO public.creator_verification (user_id, status)
SELECT DISTINCT b.user_id, 'exempt'::public.verification_status
FROM public.user_badges b
WHERE b.badge = 'founder'::public.badge_kind
ON CONFLICT (user_id) DO NOTHING;