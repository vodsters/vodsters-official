# Share button on the watch page

Add a Share action to the row that already shows views, like and dislike, placed between dislike and the three-dot menu.

## Behaviour

- Clicking Share opens a small dark dialog matching the rest of the site.
- The dialog shows the full video link in a read-only field, plus a "Copy" button that copies it and briefly shows "Copied".
- Four platform buttons — WhatsApp, Facebook, X, Telegram — each open that platform's standard share page in a new tab with the link (and video title where the platform supports it) pre-filled.
- Works for signed-out visitors; no sign-in prompt anywhere in this flow.
- Works on mobile and desktop: the icon sits in the same row with the same size, spacing and hover behaviour as like/dislike; the dialog is full-width friendly on small screens.
- English and Spanish wording for the button label, dialog title, field label, Copy/Copied and the platform names, following the existing translation setup.

## Native share sheet on mobile — recommendation

Worth it, with a safe rule: on a touch device where the browser offers the native share sheet, tapping Share opens that sheet directly; everywhere else (and if the sheet is unavailable or dismissed with an error) the dialog opens. The native sheet gives people the apps they actually use, including ones we don't list. The cost is small since the dialog exists anyway as the fallback. If you'd rather keep it dead simple, we can ship the dialog everywhere and add the native sheet later — say which you prefer and I'll adjust before building.

## Files

- `src/components/vodsters/ShareDialog.tsx` — new dialog (link field, copy, four platform links).
- `src/routes/watch.$id.tsx` — Share button in the action row between dislike and the three-dot menu, plus the open/close state and the native-sheet attempt.
- `src/lib/i18n.tsx` — new `share.*` keys in the EN and ES dictionaries.

Nothing else changes: playback, uploads, views, votes, comments and all database rules are untouched.

## Technical notes

- The share URL is built from `window.location.origin` + `/watch/<id>` on the client, so preview, production and the custom domains each produce their own correct link. Nothing is computed during server rendering.
- Copy uses `navigator.clipboard.writeText` with a `document.execCommand("copy")` fallback on a hidden field for older mobile browsers; "Copied" resets after ~2s.
- Platform targets: `wa.me/?text=`, `facebook.com/sharer/sharer.php?u=`, `twitter.com/intent/tweet?url=&text=`, `t.me/share/url?url=&text=`, opened with `target="_blank" rel="noopener noreferrer"`.
- Icon: a `lucide-react` share icon at `size-5` to match the like/dislike image icons; same `flex items-center gap-2 text-sm font-medium text-foreground hover:opacity-70` treatment. No new dependencies.
- Reuses the existing shadcn `Dialog` primitives, same as the report dialog.

## Uncertain / flagged

- Facebook's sharer ignores custom text and pulls the page's own preview data; the watch page currently has no `og:image`, so Facebook previews may show no thumbnail. Adding one is a separate change — tell me if you want it included.
- X/Twitter share host: `twitter.com/intent/tweet` still redirects correctly; `x.com/intent/tweet` also works. I'll use the `x.com` host unless you prefer otherwise.
- Whether the platform names stay in English in the Spanish version (they're brand names, so my default is yes).

## Decisions confirmed (2026-09-14)

- Native share sheet on mobile, dialog as fallback everywhere else.
- x.com host for the X share link.
- Platform names stay in English in Spanish.

## Open Graph on the watch page — included

The watch page's `head()` already runs on the server with the video's data, so the tags land in the server-rendered HTML that crawlers read. No change to how the route renders or loads data is needed.

Added to the existing `head()` in `src/routes/watch.$id.tsx`:

- `og:title` — the video title (already present, kept)
- `og:description` — the creator's own description, trimmed to ~200 characters, falling back to the current generated line when a video has no description
- `og:image` + `twitter:image` — the video's thumbnail, made absolute
- `og:url` and a self-referencing `canonical` link — `https://vodsters.com/watch/<id>`
- `og:type: video.other`, `og:site_name`, `twitter:card: summary_large_image` (already present, kept)

Thumbnail note: thumbnails are stored as site-relative paths (`/api/public/thumbnails/...`), which crawlers reject. They'll be prefixed with `https://vodsters.com` to form an absolute URL. Videos with no stored thumbnail simply omit the image tags rather than shipping a placeholder.

Two things to flag:
- Existing thumbnails are whatever size was generated at upload; they aren't cropped to the 1200x630 that WhatsApp/X prefer. Previews will still render, just possibly at a different crop. Resizing them is a separate job if you want it.
- Link previews only update on the live site after a publish, and platforms cache what they last fetched — Facebook/X debuggers can force a refresh.
