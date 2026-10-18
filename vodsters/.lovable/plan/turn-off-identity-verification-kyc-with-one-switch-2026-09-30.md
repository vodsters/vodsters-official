# Turn off identity verification (KYC) with one switch

## Every place that references KYC / Didit today
**Upload flow (what users see)**
- Upload box: before showing the file picker it checks verification status and shows the verification screen instead.
- Verification screen: consent text, "Verify my identity" button, checking/unfinished/rejected/review/banned/error panels, support email.
- English and Spanish texts for all of the above (about 30 lines per language).

**Server checks and Didit connection**
- Both upload entry points (creating the upload slot, saving the video) run the verification check before anything happens.
- Verification logic: statuses, attempt counting, consent version, identity bans, lifting bans, recording funnel events.
- Didit connection: creating sessions, reading session status, the face ban list.
- User-side verification actions: status, start, continue, polling, gate-opened logging.
- Admin actions: list, approve, reset attempts, identity ban, lift ban, funnel numbers.
- Didit webhook address (receives results from Didit).
- Daily job that lifts 1-year identity bans when they expire.

**Admin page**
- "Verification" tab: KYC funnel, people table with status, vendor_data, and approve/reset/ban/lift buttons.

**Public text**
- Privacy policy: "Identity verification" section, plus the four related lines in the summary, Section 1, Section 4 (sharing) and Section 7 (retention), in English and Spanish.
- "What is Vodsters?" window: talks about human creators but never mentions verification. Nothing to change there.
- Terms of use: no mention of verification. Nothing to change there.
- The blue "verified" badge on channels is a separate badge you give by hand, not KYC. It stays as it is.

**Data (kept, nothing deleted)**
- Verification records, identity bans, Didit webhook log, funnel events.

## What changes
1. **One on/off switch** for identity verification, set to **off**. Turning it back on brings everything back exactly as today.
2. **New one-time checkbox before the first upload** (when the switch is off): "I confirm I'm 18 or older and that my videos are made by me, not generated with AI." Spanish: "Confirmo que tengo 18 años o más y que mis vídeos los hago yo, no están generados con IA." After ticking it and pressing Continue, the upload box opens. It never shows again for that person. The date it was accepted is saved.
3. **Any signed-in user can upload** after that checkbox. The server also checks that they accepted it.
4. **Bans still work:**
   - People with an active identity ban still can't upload, and see a short, neutral message: "Uploading isn't available on this account." There's no mention of identity or faces.
   - Normal account bans work as today.
   - The daily job that lifts expired 1-year bans keeps running.
5. **No new Didit sessions.** Starting or continuing verification is refused on the server. The webhook address stays online but won't receive anything new.
6. **Admin:** the Verification tab (funnel, table and actions) is hidden. The data stays in the database and comes back when the switch is turned on.
7. **Privacy policy (EN/ES):**
   - Remove the "Identity verification" section and the four lines that point to it.
   - Do not bring back the old "We do not process sensitive personal information" / "We do not collect any information from third parties" lines. In their place (summary and Section 1), say: "We no longer carry out identity verification for new uploads." (ES: "Ya no realizamos verificación de identidad para nuevas subidas.")
   - Add a short line about the new checkbox: "Before their first upload, creators confirm they are 18 or older and that their videos are their own work, not AI-generated. We store the date of this confirmation."
   - Keep one honest line for people who already verified: "Creators who verified their identity in the past did so through our former partner Didit, which keeps that data for up to 2 years before deleting it. Ban records from that time are kept as described in Section 7." The Section 7 line about ban records stays.
   - Update the "last updated" date.

## Technical details
- `src/lib/kyc-config.ts`: `export const KYC_ENABLED = false` (imported by both client and server).
- Migration: `public.upload_confirmations (user_id uuid pk → auth.users, accepted_at timestamptz default now(), text_version text)`. It has GRANTs (select/insert for authenticated, all for service_role), RLS on, and policies that let a user select and insert only their own row.
- New `src/lib/upload-confirmation.functions.ts`: `getMyUploadConfirmation`, `acceptUploadConfirmation` (auth middleware).
- `verification.server.ts` `assertUploadAllowed`: when off, block only on an active identity ban (`identity_banned` status, `upload_blocked`, or an un-lifted `identity_bans` row), then require an `upload_confirmations` row. When on, behaviour is unchanged. The existing account-ban guard is untouched.
- `verification.functions.ts`: `startVerification` / resume / `logGateOpened` return early or throw when off. `getMyVerification` reports "can upload" apart from bans.
- `UploadDialog.tsx`: when off, show a new `UploadConfirmationGate` (checkbox + Continue) instead of `VerificationGate`, or a banned panel. `VerificationGate` stays in the code but isn't used.
- `admin.tsx`: hide the Verification trigger and content, and skip its queries, when off. `verification.admin.functions.ts` is not changed.
- `privacy.tsx` and `i18n.tsx`: text edits as above; new `confirm.*` keys. The `verify.*` keys stay for later.
- Webhook, daily ban sweep, cron job and Didit secrets are not changed.
