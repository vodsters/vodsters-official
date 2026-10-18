# Fix "Continue verification" doing nothing, and the misleading wording

## What's actually wrong (confirmed)

Your account `gioudycontact@gmail.com` is pending with one Didit session started at 09:19 today. I asked Didit directly about that session: it answers **HTTP 200, status "Not Started"** — meaning you opened the flow and cancelled before submitting anything. The session is still perfectly usable.

The bug is a field-name mismatch. Didit returns the link to continue the session in a field called **`session_url`**, but our code reads a field called `url`. So when you click "Continue verification":

1. We ask Didit about the session — it says the session is still open (correct).
2. We look for `url`, find nothing, and hand back "no link".
3. The button has nothing to redirect to, so the screen just re-renders unchanged — it looks dead.

Nothing else is broken: no attempt is counted, the session isn't lost, and the server upload gate is unaffected.

Second issue, separate: the pending screen always shows the spinner and "Checking your verification…", even when the person never submitted anything. Didit's session status does distinguish the two cases, we just weren't using it.

## What I'll change

**1. Read the right field**
Use Didit's `session_url` (keeping `url` as a fallback) when reopening a session, so "Continue verification" actually sends you back to Didit.

**2. Treat truly dead sessions as expired**
If Didit reports the session as expired, abandoned or past its expiry time, set the status to `expired` (no attempt counted) and show the normal "start verification" screen, exactly as you asked.

**3. Two different pending screens**
Ask Didit once (when the gate opens) whether the session was submitted or merely started:

- Submitted, waiting for the result → spinner, "Checking your verification…" (unchanged).
- Started but not finished → no spinner, title **"Finish your verification"**, text **"You started verifying your identity but didn't finish. Continue where you left off."**, button **"Continue verification"**.
- If Didit can't be reached, fall back to today's "checking" screen with the continue button.

Spanish versions of both new strings added alongside the existing ones.

**4. Leave your test account as it is**
`gioudycontact@gmail.com` stays pending with its current session, so you can test continuing the unfinished verification yourself.


## Technical notes

- `src/lib/didit.server.ts`: add `session_url` (and `expires_at`) to the decision type; new helper returning whether a session is *open-but-unsubmitted* vs *submitted/processing*; treat a past `expires_at` as expired.
- `src/lib/verification.functions.ts`: `resumeUrl` reads `session_url ?? url`; `MyVerificationState` gains `pendingStage: "submitted" | "unfinished" | "unknown"`; a new lightweight server fn (`getPendingStage`) does the single Didit lookup for the gate so the 4-second poll keeps hitting only our own database.
- `src/components/vodsters/VerificationGate.tsx`: split the pending panel on `pendingStage`; call `getPendingStage` once on mount while pending.
- `src/lib/i18n.tsx`: new keys `verify.unfinishedTitle`, `verify.unfinishedBody` in EN and ES.
- No database schema change, no change to the server-side upload gate.

## Verification

Type-check, then a browser pass as the test account: confirm the unfinished screen appears without a spinner and that "Continue verification" lands on Didit's hosted page.
