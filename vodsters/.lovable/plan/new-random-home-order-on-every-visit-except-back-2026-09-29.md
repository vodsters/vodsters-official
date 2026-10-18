# New random home order on every visit (except Back)

## What changes
- Every time someone goes to the home page (logo, Home link, sidebar, coming from History or any other page), the videos get a brand-new random order and the page starts at the top.
- Pressing the browser Back button to return to the home page keeps the exact same order, the videos already loaded, and the scroll position.
- The category view works the same way: a new order each time you open a category, the same order when you come back with Back.
- Clicking the logo while already on the home page also counts as a new visit and reshuffles.
- Everything else stays the same: batches of 24, no repeats or skips within one visit, same layout.

## How it works (plain terms)
Each visit in the browser's history gets its own tag. The home feed is stored per tag: a new visit means a new tag, which means a new random order. Going Back returns to the old tag, so the saved order and position come back.

## Technical details
- In `src/routes/index.tsx`, add the history entry key (`location.state.__TSR_key`, unique per history entry and preserved on back/forward) to the loader deps and to the feed query key: `["home-feed", category ?? "all", entryKey]`.
- New entry → new query → server draws a new seed on page 1. Back/forward → same key → cached pages reused (staleTime stays Infinity so it never reshuffles itself).
- Raise the feed's `gcTime` to 30 minutes so a Back press after a while still finds the saved order.
- Scroll: existing `scrollRestoration: true` restores position on Back; new visits start at the top (router default for push navigations). Verify both in the browser.
- First server render keeps passing its first page to the browser, so no mismatch on a fresh load.
- Only the home/category page changes; search, subscriptions and history stay as they are.
