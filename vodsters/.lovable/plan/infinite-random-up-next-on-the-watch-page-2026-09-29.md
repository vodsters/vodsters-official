# Infinite, random "Up next" on the watch page

## What's happening now
The "Up next" list takes the 60 newest public videos, removes the one being watched, and shows only the first 12. So it always stops at 12.

## What will change
- "Up next" shows 24 videos at first, then loads 24 more each time you scroll near the bottom, until every other public video has been shown.
- The video you're watching is never in the list. No repeats, no gaps.
- Order is random, the same way as the home page: a new random order each time a video is opened (from "Up next", home, a link, anywhere), and every batch continues that same order.
- Pressing Back to a video you watched earlier brings back the same "Up next" order you had there.
- Layout doesn't change: the side column on desktop, and below the video (and comments) on mobile. Scrolling works the same in both.
- A small loading indicator shows while the next batch loads, like the home page.

## Technical details
- `listHomeFeed` in `src/lib/podcasts.functions.ts` gets an optional `excludeId` (uuid) filter (`neq("id", excludeId)`), reusing the same seeded ordering and 24-item pages. Home/category calls unchanged.
- `src/routes/watch.$id.tsx`: loader drops `listPublicPodcasts()` and primes the first page via `ensureInfiniteQueryData` with key `["up-next", id, entryKey]`, using the same history-entry key (`__TSR_key`) trick as the home page so Back reuses the cached order (30-minute cache, same as home) and each new visit draws a new seed. Component uses `useSuspenseInfiniteQuery` + existing `useInfiniteScroll` sentinel under the grid, same mapping to `EpisodeCard`, de-duplicated by id.
- No change to other pages, database, player, or view counting.
