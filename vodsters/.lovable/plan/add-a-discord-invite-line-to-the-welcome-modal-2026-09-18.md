# Add a Discord invite line to the Welcome modal

## Change

In the "Welcome to Vodsters!" modal, insert a new paragraph between the
"Right now this is an early prototype…" paragraph (`welcome.p4`) and the
"Santiago - CEO Vodsters" signature:

> Join our Discord: https://discord.gg/hWxAScRMtr

- The URL renders as a link, opens in a new tab, `rel="noopener noreferrer"`.
- Styled as a link consistent with the modal's dark theme (theme link color
  with underline, hover state) — same paragraph spacing (`space-y-4`), so it
  matches the surrounding body text on desktop and mobile automatically.
- Only the label ("Join our Discord:") is translated; the URL stays identical.

## Files touched

1. `src/lib/i18n.tsx`
   - Add `"welcome.discord": "Join our Discord:"` (EN)
   - Add `"welcome.discord": "Únete a nuestro Discord:"` (ES)
2. `src/components/vodsters/TopBar.tsx`
   - New `<p>` in the modal body between the `welcome.p4` paragraph and the
     signature paragraph, containing the translated label plus the
     `<a href="https://discord.gg/hWxAScRMtr" target="_blank" rel="noopener noreferrer">https://discord.gg/hWxAScRMtr</a>` link.

## Notes

- The contact section at the bottom of the modal is untouched.
- Nothing else in the modal, header, or i18n dictionaries changes.
- Verification: type-check, then Playwright check that the modal shows the
  Discord line with a working link (correct href/target) at desktop and
  mobile widths.
