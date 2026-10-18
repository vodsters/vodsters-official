# Turn identity verification back on, with a whitelist for creators who uploaded while it was off

## Who gets whitelisted
Verification was switched off on 2026-09-30 at 18:30 UTC. Since then, **23 creators** have uploaded at least one video:
- **13 will be whitelisted** (newly marked Exempt).
- 4 are already Exempt (founders), and stay that way.
- 6 are already Approved through Didit, and stay that way.
- None are identity-banned.

## What changes
1. **Verification is back on.** The verification screen before uploading, Didit sessions, the server checks on both upload steps, and the admin Verification tab (funnel, people table, buttons) all work exactly as they did before.
2. **Whitelist.** The 13 creators get the Exempt status, the same one founders have, so they can upload without verifying. They show as "Exempt" in the Verification tab.
3. **Remove exemption.** A new "Remove exemption" button appears in the Verification tab for Exempt people. It moves them to "Not started", so they must verify before their next upload. It asks you to confirm first.
4. **Bans:** normal account bans still apply to everyone, including exempt creators. Identity bans work as before.
5. **Privacy policy (EN/ES):** restore the "Identity verification" section and the four related lines (summary, Section 1, Section 4, Section 7) exactly as they were before verification was turned off, and remove "We no longer carry out identity verification for new uploads." The 18+/no-AI line was already removed earlier. The "last updated" date is refreshed.

Nothing else changes.

## Technical details
- `src/lib/kyc-config.ts`: `KYC_ENABLED = true`, and update the comment.
- Data update (run_sql): for each distinct `podcasts.user_id` with `created_at >= '2026-09-30T18:30:57Z'`, upsert `creator_verification` with `status = 'exempt'`. Skip rows already `exempt`, `approved`, `identity_banned` or `upload_blocked`. This should affect 13 rows, and the count is checked after the update.
- `verification.admin.functions.ts`: new admin-asserted `adminRemoveExemption({ userId })`. It only acts on `exempt` rows and sets `status = 'not_started'` and `attempts = 0`. `admin.tsx` adds the button with a confirmation dialog on Exempt rows.
- `privacy.tsx`: restore the EN/ES text from the version before commit 8695646 (the switch-off), keeping later unrelated edits.
- Check afterwards: a whitelisted account opens the upload box directly, a non-exempt test account sees the verification screen, and the server refuses a non-exempt upload.
