# Remove the Founding Creator Program from the site

The program is closed (all 20 slots filled). Remove the home-page link and the auto-opening modal. The Welcome modal and the founder badge system stay untouched.

## What gets removed

1. **Home-page link** — the "Founding Creator Program" link at the top right of the video grid (visible only when logged out), including the `foundingOpen`/`setFoundingOpen` state and the `<FoundingCreatorModal>` mount.
2. **Modal component** — delete `src/components/vodsters/FoundingCreatorModal.tsx` (this also removes the auto-open timer and the `vodsters-founding-modal` localStorage flag).
3. **i18n strings** — remove the `founding.*` keys (title, sr, intro, lead, b1–b6, signature, contact) and the `home.foundingProgram` key from both the English and Spanish dictionaries in `src/lib/i18n.tsx`.

## What stays exactly as it is

- **Welcome modal + "What is Vodsters?" button** — lives in `TopBar.tsx`, untouched by this change.
- **Founder badges** — the badge system is fully independent: badges are stored in the `user_badges` table and rendered by `NameBadges.tsx` / `badges.functions.ts`. Neither references the modal, the link, or any `founding.*` string. Existing founders' badges keep working with zero changes.

## Files touched

- `src/routes/index.tsx` — remove the import, the state, the link, and the modal mount
- `src/components/vodsters/FoundingCreatorModal.tsx` — deleted
- `src/lib/i18n.tsx` — remove the `founding.*` and `home.foundingProgram` keys (EN + ES)

No database, upload, playback, or badge changes.

## Verification

- Type-check clean.
- Playwright: home page shows no founding link (logged out), no auto-opening modal after 2 s, Welcome modal still opens from "What is Vodsters?".
