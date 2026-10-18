# Infinite scroll for video lists

## Where the limits are
- **Home (all videos):** capped at 60 — this is why 3 of the 63 videos never show.
- **Home filtered by category:** capped at 60.
- **Search results:** videos capped at 30 (channel matches capped at 10 — fine as a short list, left as is).
- **Subscriptions page:** capped at 60.
- **History page:** capped at 60 most recent watches.
- **Channel pages:** no cap — they already show every video. Nothing to fix.

## What changes
- Home, category view, search, subscriptions and history load **24 videos at a time**.
- When you scroll near the bottom, the next 24 load automatically, with a small spinner at the end of the grid, until everything is shown. Then loading stops.
- The first 24 are still ready when the page opens (no blank screen, good for link previews and search engines).
- Layout, cards and grid stay exactly the same.

## Order
- Search, subscriptions and history keep their current order.
- Home (and category view) stay fully random across all videos: a random seed is created once per visit, and the server orders every video by that seed. Each new batch continues the same random order, so nothing repeats or is skipped. A new visit gets a new order.

## Technical details
- Server functions (`listPublicPodcasts`, `listPublicPodcastsByCategory`, `searchPodcasts`, `listSubscriptionFeed`, `listMyHistory`) take an optional `offset` (validated, default 0) and use `.range(offset, offset + 23)` with the existing ordering (created_at desc, id desc as tie-breaker; search gets id as tie-breaker after views). They return `{ items, nextOffset | null }`.
- Pages switch to `useSuspenseInfiniteQuery` (loader primes the first page with `ensureInfiniteQueryData`), plus a shared `useInfiniteScroll` hook with an IntersectionObserver sentinel (rootMargin ~600px).
- Home seeded order: a new database function `public_podcasts_seeded(seed, category, offset, limit)` (security invoker, public+ready only) orders by `md5(id::text || seed)`, stable for a given seed. The seed is generated once per visit in the browser after hydration; the server-rendered first batch uses newest-first, then the client refetches with the seed so SSR and first render still match. The old client-side shuffle is removed.
- Duplicates guarded by id when appending.
- Upload gate, playback and other pages untouched.
