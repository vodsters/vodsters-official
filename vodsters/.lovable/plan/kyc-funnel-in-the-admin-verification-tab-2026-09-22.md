# KYC funnel in the admin Verification tab

Add a small funnel panel at the top of the Verification tab showing how many people reach each step, in total and week by week.

## The three steps

1. **Opened the gate** — the verification screen was shown to them (instead of the upload box).
2. **Started verification** — they ticked the consent box and a Didit session was created.
3. **Finished** — a final result arrived, split into approved / rejected / needs review.

Counting starts from the moment this goes live, so the first week will be partial and earlier weeks show nothing.

"Opened" counts unique people: once per person in the total, and once per person in each week. Every single open is still recorded, it is just counted as one per person. Starts and results are counted per attempt, so a retry shows up as a new start and a new result.

## What you will see

- A row of totals: Opened, Started, Finished, with the drop-off percentage between steps.
- A weekly table underneath (most recent week first, Mondays as week start, last 12 weeks): Opened, Started, Approved, Rejected, Needs review.
- The rest of the Verification tab (the people list and its buttons) is untouched.

## Technical notes

- New table `public.verification_events` (`id`, `user_id`, `kind` enum `verification_event_kind`: `gate_opened` | `session_started` | `decision_approved` | `decision_rejected` | `decision_needs_review`, `created_at`). RLS on; admin-only SELECT via `private.has_role`; no client INSERT (writes happen with the service role from server code). GRANTs: `SELECT` to `authenticated`, `ALL` to `service_role`. Index on `(created_at)` and `(kind, created_at)`.
- New server-only helper `logVerificationEvent(userId, kind)` in `src/lib/verification.server.ts` using `supabaseAdmin`, failure-tolerant (never breaks the verification flow).
- `gate_opened`: recorded by a new authenticated server fn in `src/lib/verification.functions.ts`, called once per mount from `VerificationGate.tsx` when the gate actually renders (deduped per mount, non-exempt users only).
- `session_started`: recorded in `startVerification` right after a Didit session is created successfully.
- `decision_*`: recorded inside `applyDecision` in `verification.server.ts`, so both the webhook and the resume/missed-decision path are covered; `expired` is not a finish and is not logged.
- New `adminVerificationFunnel` server fn in `src/lib/verification.admin.functions.ts`: admin-asserted, aggregates totals and the last 12 ISO weeks and returns a compact shape for the UI. `gate_opened` is aggregated as `COUNT(DISTINCT user_id)` per week and distinct across the whole range for the total (so the total is not the sum of the weekly column); the other kinds are plain row counts.
- New funnel block rendered above the existing table inside the Verification tab in `src/routes/_authenticated/admin.tsx`, using existing card/table styles. Admin-only page, so no new i18n strings needed (the tab is English like the rest of the dashboard).
