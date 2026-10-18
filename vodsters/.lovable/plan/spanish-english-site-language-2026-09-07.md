# Spanish / English site language

Visitors whose browser is set to Spanish see Vodsters in Spanish; everyone else sees English. Anyone can switch from the profile menu in the top right.

## How it behaves

- On first visit, the site checks the browser's preferred language. Spanish (any variant: es, es-ES, es-419, es-MX...) shows Spanish; all other languages show English.
- The profile menu (the one with My Channel, My Videos, Log out) gets a "Language / Idioma" item with EN and ES, showing a check next to the active one. This appears for logged-out visitors too, so they can switch as well.
- The chosen language is remembered on the device and wins over the browser setting from then on.
- Switching is instant, no page reload, and doesn't sign anyone out.

## What gets translated

All visible wording on the main screens:

- Top bar, sidebar (Home, Explore, Subscriptions, History, categories), profile menu
- Home, Watch, Channel, Search, History, Your videos
- Upload and Edit dialogs (labels, helper text, the 10-minute rule notice, success/error messages)
- Comments, notifications, subscribe/like buttons, report dialog, sign-in popup, Founding Creator popup, welcome popup, install prompt, footer, 404 and error screens
- Relative dates and counts ("2 days ago", "1.2K views", durations)

Not translated: the Terms and Privacy pages, the admin tools, and anything creators type themselves (video titles, descriptions, comments, channel names).

## Wording quality

The Spanish text is written by hand, so it's instant, costs nothing, and reads naturally. Nothing is sent to a translation service at runtime.

## Untouched

Uploading, resumable uploads, video processing, playback, verification, badges, moderation, and every database rule stay exactly as they are. This is wording and one menu item only.

## Technical notes

- New `src/lib/i18n.tsx`: a small React context provider with a flat key/value dictionary for `en` and `es`, a `t(key, vars?)` helper with simple `{count}` interpolation, `useLanguage()` for the current language and setter, browser detection via `navigator.languages` with `localStorage("vodsters.lang")` override, and `<html lang>` kept in sync.
- No i18n library added; no server changes, no new dependencies.
- Provider mounted in `src/routes/__root.tsx` inside `QueryClientProvider`. Language resolution runs after hydration to avoid SSR/client mismatch (initial render uses English, then swaps on the client for Spanish browsers).
- Hard-coded strings in the listed components/routes replaced with `t("...")` calls. `src/lib/format.ts` and `src/lib/categories.ts` gain language-aware label helpers (category values stored in the database stay unchanged English keys; only their display labels are localized).
- `TopBar.tsx` gains a `DropdownMenuSub` (or a labelled group with two items) for EN/ES in both the signed-in and signed-out menus.
