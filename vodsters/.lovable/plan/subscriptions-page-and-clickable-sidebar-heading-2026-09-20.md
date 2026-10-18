# Subscriptions page and clickable sidebar heading

## What the user gets

- The "Subscriptions" heading in the left sidebar becomes a link with a right-pointing chevron, so it clearly navigates.
- A new Subscriptions page listing videos only from channels the person follows, newest first, using the same cards and grid as the home page.
- Signed out: the heading link is not shown (the subscription list is already hidden when signed out). Visiting the page directly shows a sign-in prompt.
- No subscriptions yet: a friendly panel explaining that videos from channels you follow will appear here, with a button to browse the home feed.
- Same behaviour on mobile, including inside the nav drawer, since the drawer renders the same sidebar content.

## Behaviour details

- Heading row: "Subscriptions" plus a small chevron-right, same text size/weight as today, hover highlight matching other sidebar rows. Clicking closes the mobile drawer (existing `onNavigate`).
- The existing subscribed-channel list with its Show more/less toggle stays exactly as is, below the heading.
- Page order: newest video first across all followed channels. Only public, ready videos appear.

## Technical notes

Files touched:
- `src/lib/subscriptions.functions.ts` — new authenticated server function `listSubscriptionFeed`: reads the caller's `subscriptions` rows, then fetches public+ready podcasts for those creator ids via the public client, newest first, capped at 60, with channel handles attached (same select/shape the home feed uses, so `EpisodeCard` needs no change).
- `src/components/vodsters/SideNav.tsx` — heading becomes a `Link to="/subscriptions"` with `ChevronRight`; rendered only when signed in, as now.
- `src/routes/subscriptions.tsx` — new page, modelled on `src/routes/history.tsx`: TopBar, ResponsiveSideNav, MobileNavTrigger, `useQuery` gated on auth, same grid classes, empty/sign-in panels, its own `head()` metadata (title, description, og:title, og:description, og:type, twitter:card).
- `src/lib/i18n.tsx` — new EN/ES keys: `subs.title`, `subs.loading`, `subs.signInTitle`, `subs.signInBody`, `subs.emptyTitle`, `subs.emptyBody`, `subs.browseCta`. Existing `nav.subscriptions` is reused for the sidebar heading.

No database changes. Upload, playback, votes, and badge logic untouched.

## Uncertain / flagged

- The page is client-fetched after sign-in (like History), so it is not server-rendered; that is intentional for private data.
- Only public, ready videos from followed creators show; a creator's unlisted or private uploads never appear.
- Cap of 60 videos, matching the home feed. No pagination unless you want it.
