# Creator identity verification with Didit

Goal: only verified (or exempt) creators can upload. Verification runs at Didit; we store
identifiers and status only — never names, document data or images.

Build against Didit's sandbox first, switch to live at the end of Phase 5.

---

## Phase 1 — Data model + secrets

New table `creator_verification` (one row per account):

- `user_id` (primary key), `status`, `attempts`, `exempt` handling via status
- `didit_session_id`, `didit_user_uuid` (identifiers only)
- `consent_at`, `consent_version`
- `last_decision_reason`, `session_started_at`, `updated_at`

Statuses: `not_started`, `pending`, `approved`, `rejected`, `needs_review`, `expired`,
`identity_banned`, `exempt`.

New table `identity_bans` (survives account deletion — no cascade to accounts):

- `id`, `user_id`, `didit_session_id` (null for exempt founders), `didit_blocklist_entry_id`
  (null when there was no session to blocklist)
- `ban_number` (1 = one year, 2+ = permanent), `banned_at`, `expires_at` (null = permanent)
- `lifted_at`, `created_by`

A ban removes upload access on that one account only. The account keeps existing and can still
watch everything. Founders (exempt) have no Didit session, so their ban is account-only — no
blocklist entry at Didit. Another account belonging to the same person is watch-only by default,
and if they try to verify it Didit's face blocklist declines them.

New table `didit_webhook_events` for idempotency: `session_id` + event id unique, plus
`received_at`. A repeat delivery is recognised and acknowledged without re-processing.

Row security: a user may read only their own verification row and never write it; all writes
happen server-side. Ban tables are admin-only. Every table gets explicit grants.

Seed: the 20 founding creators (everyone holding the founder badge) get status `exempt`.

Secrets to add (I'll open the secure form; you paste the values from Didit's dashboard —
Business console → API keys / Workflow):

- `DIDIT_API_KEY`
- `DIDIT_ENVIRONMENT` ("sandbox" now, "live" later) — webhook events are filtered against this
  secret, not against the site URL
- `DIDIT_WEBHOOK_SECRET`
- `DIDIT_WORKFLOW_ID`

## Phase 2 — Server logic

- `verification.functions.ts`: read my own status; start a session (requires consent recorded,
  attempts < 3, status not `pending`/`needs_review`/`identity_banned`); records consent
  timestamp + text version.
- Resuming: a user who returns while `pending` gets their existing Didit session back if it is
  still valid. If Didit reports it expired or abandoned we set status `expired` and let them
  start a new one — expired/abandoned never counts as an attempt.
- `didit.server.ts`: creates the session at Didit with our workflow ID and our user id as
  `vendor_data`; reads session state; blocklist add/remove calls. API key stays server-side only.
- Gate enforcement inside the two real upload boundaries: the upload-slot request in
  `stream.functions.ts` and the save step in `podcasts.functions.ts` both reject unless the
  caller is `approved` or `exempt`. This is the check that actually matters — the dialog is
  only cosmetic. Confirmed: nothing else in the project starts an upload or saves a video —
  the Cloudflare upload helper is called from `stream.functions.ts` only, and the video row is
  inserted in `podcasts.functions.ts` only.
- Attempt counting and state transitions live in one server-side helper so the webhook, the
  admin overrides and the scheduled job all agree.

## Phase 3 — Webhook

Public endpoint `POST /api/public/didit-webhook`:

- Reads the raw body, verifies `X-Signature-V2` as HMAC-SHA256 over the canonicalised JSON
  (keys sorted recursively, whole-number floats shortened to integers) using Web Crypto
  (`crypto.subtle`) — no Node crypto, the runtime is an edge worker.
- Rejects when `X-Timestamp` is older than 5 minutes.
- Ignores events whose `environment` field doesn't match the `DIDIT_ENVIRONMENT` secret — our
  preview and live site share one database, so this filter matters.
- Idempotent via the events table; returns quickly (well under 5 seconds) so Didit's retries
  at ~1 and ~4 minutes are acknowledged rather than reprocessed.
- Mapping: Approved → `approved`; Declined → `rejected` and counts as an attempt (3rd failure
  becomes `needs_review`, no new sessions); In Review → `needs_review`; decline reason
  `FACE_IN_BLOCKLIST` → `identity_banned`.
- The redirect back from Didit never sets status — only the webhook does.

## Phase 4 — Upload gate UI

- The Upload button opens a gate dialog instead of the upload box whenever the signed-in user
  isn't `approved`/`exempt`.
- Consent step: short explanation (ID + selfie via Didit), 18+ notice, privacy-policy link, and
  a checkbox that must be ticked before the "Verify my identity" button enables. Copy stays
  placeholder text for you to write. Consent is recorded server-side before the session starts.
- After returning from Didit: a "checking your verification" state that polls our own status
  until it changes, with a fallback message if it stays pending.
- One panel per state: pending, rejected with attempts left, needs_review ("a person will
  review this"), identity_banned (watching still works, uploading doesn't), expired (start
  again), and provider-unavailable.
- English and Spanish strings via the existing i18n setup.

## Phase 5 — Admin tools and ban lifecycle

- New section on the admin page: users listed by verification status, filterable.
- Actions: approve manually (override), reset attempts, identity ban, lift ban. You review
  `needs_review` cases here; the gate shows users a contact email (you'll supply the address).
- Identity ban calls Didit's blocklist API with the user's session id, then stores the blocklist
  entry id, ban number, `banned_at` and `expires_at`. First ban one year, second permanent.
- Exempt founders have no Didit session, so banning them only removes upload access on that
  account — no blocklist entry. The admin UI states this difference plainly on the ban action,
  so it's never mistaken for a face-blocklist ban.
- Daily scheduled job (same pattern as the existing hourly upload sweep, authenticated with the
  cron secret) finds expired one-year bans, removes the blocklist entry at Didit and restores
  upload access.
- Deleting an account leaves the ban record and blocklist entry in place.
- Switch to live credentials: set `DIDIT_ENVIRONMENT` to "live" and reset every non-exempt
  `approved` status from sandbox testing back to `not_started`, then verify one real session
  end to end.

## Uncertainties

- Exact Didit endpoint paths, blocklist payload shape and decline-reason strings come from their
  docs/dashboard; I'll confirm against the sandbox in Phase 2 before wiring the mapping.
- Whether Didit's session id stays usable for a blocklist entry long after verification.
- Mobile camera/liveness failures are a known source of legitimate rejections — the 3-attempt
  limit plus manual override is the safety valve.
