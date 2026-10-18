# Replace header info icon with "What is Vodsters?" text button

## What changes

In `src/components/vodsters/TopBar.tsx`, replace the circular ⓘ icon button (the one that opens the Welcome modal) with a text button that reads **"What is Vodsters?"** in English and **"¿Qué es Vodsters?"** in Spanish.

- Same click behaviour: it still opens the existing Welcome modal via `setWelcomeOpen(true)`.
- Nothing inside the modal changes.

## Files to touch

1. `src/lib/i18n.tsx` — add new top-bar translation keys.
2. `src/components/vodsters/TopBar.tsx` — swap the icon button for a text button and handle mobile crowding.

## i18n

Add two new keys in the `// Top bar` section:

- English:
  - `"top.whatIsVodsters": "What is Vodsters?"`
  - `"top.aboutShort": "About"`
- Spanish:
  - `"top.whatIsVodsters": "¿Qué es Vodsters?"`
  - `"top.aboutShort": "Acerca de"`

The existing `"top.about"` key can be removed because the icon it labelled is no longer used.

## Styling

The new button sits immediately to the left of the Upload button in the right-hand action group.

- Use the existing `Button` component with `variant="secondary"` and `size="sm"` so it matches the header's height and vertical rhythm.
- `rounded-full`, `h-9`, text-sm font-medium, `bg-secondary` / `text-secondary-foreground`, hover state `hover:bg-accent`.
- No primary color — it must stay visually secondary to the Upload button.
- Add `whitespace-nowrap` so the label never wraps to two lines.

## Mobile handling

The full text "What is Vodsters?" is too long for very narrow screens and would push the Upload button or logo out of place. Use a responsive text label:

- On `sm` breakpoints and up: show `{t("top.whatIsVodsters")}`.
- Below `sm`: show `{t("top.aboutShort")}` ("About" / "Acerca de").

Both widths keep a text-only button — no icon reappears on mobile. The shorter label still fits the same button styling and keeps the header compact on phones.

## Cleanup

- Remove the `infoIconAsset` import from `TopBar.tsx`.
- No other components, routes, or upload/playback logic are affected.
