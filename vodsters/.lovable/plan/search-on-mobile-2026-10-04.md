# Search on mobile

## What changes for people
- Phones (below 768px wide) get a magnifying-glass button in the header, just left of the About button.
- Tapping it covers the header with a full-width search bar, keyboard open, plus a back arrow on the left that returns to the normal header (Escape does the same).
- Submitting searches exactly like desktop and opens the same results page; the bar then closes. Empty searches do nothing, same as desktop.
- Tablet and desktop headers look and behave exactly as they do now.
- Tested at 360px wide: nothing overflows or wraps, signed in and signed out, in English and Spanish.

## Technical details
- Only src/components/vodsters/TopBar.tsx and src/lib/i18n.tsx change.
- New `mobileSearchOpen` state. The icon button uses `md:hidden`. When open, an absolutely positioned overlay (`absolute inset-0 z-50 bg-background md:hidden`) renders: back button (ArrowLeft) plus a form with `autoFocus` input sharing the existing `query` state and `submitSearch` handler; after navigation it sets `mobileSearchOpen` false.
- Header gets `relative`. To fit 360px: logo wrapper gets `min-w-0 shrink`, logo image a slightly smaller mobile height (`h-9 sm:h-11`), right-hand group keeps `shrink-0`, mobile gaps stay `gap-1`.
- New EN/ES strings for the button and back labels: "Search"/"Buscar" (reuse `top.search` if present) and "Close search"/"Cerrar búsqueda".
- Check with Playwright at 360x800: header scrollWidth equals viewport, search opens with focus, submitting lands on /search?q=..., desktop 1280 screenshot unchanged.
