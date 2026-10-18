# Sidebar: collapse subscriptions to 7 + sort by latest upload

## Current state (verified)

- `src/components/vodsters/SideNav.tsx` renders every subscription in `followed.map(...)` with no cap; the Explore/category list sits below it.
- `src/lib/subscriptions.functions.ts` `listMySubscriptions` returns rows ordered by subscription date (newest follow first — not alphabetical). It already queries each creator's public ready podcasts ordered by `created_at` desc to refresh name/avatar, so each creator's **latest upload timestamp is already in memory** in that function; capturing it adds no query.
- The Explore section already has a "Show more / Show less" chevron toggle (`showAllCategories` state, `ChevronDown`/`ChevronUp`, `t("common.showMore")` / `t("common.showLess")`) — the pattern to mirror.
- i18n: existing `common.showMore` / `common.showLess` keys already exist in EN and ES — reused, no new strings needed.
- The same `SideNavContent` component renders in the desktop sidebar and the mobile nav drawer, so one change covers both.

## Behaviour after

- Subscriptions sorted by the creator's most recent public upload, newest first; creators with no public uploads fall to the bottom (tie-broken by subscription date).
- First 7 shown; if more than 7, a "Show more" row with a chevron reveals the rest; clicking again collapses ("Show less").
- Default collapsed on every page load (same as the Explore toggle).
- 7 or fewer subscriptions: no control rendered.
- Mobile drawer gets the identical behaviour automatically.

## Changes

1. `src/lib/subscriptions.functions.ts` — capture `created_at` of each creator's latest podcast into the existing `latest` map, return it as `latestUploadAt`, and sort the final list by it (descending; nulls last, tie-break on subscription `created_at` desc). No new queries.
2. `src/components/vodsters/SideNav.tsx` — add `showAllSubscriptions` state (default false), slice `followed` to 7 unless expanded, and render a Show more/less button below the list when `followed.length > 7`, copying the exact markup/classes of the Explore toggle (`ChevronDown`/`ChevronUp`, `common.showMore`/`common.showLess`).

No i18n edits needed (keys exist). No database changes.

## Files touched

- `src/lib/subscriptions.functions.ts`
- `src/components/vodsters/SideNav.tsx`

## Verification

- Type-check (`bunx tsgo --noEmit`).
- Playwright: desktop sidebar with >7 subscriptions shows 7 + "Show more", expands/collapses; ≤7 shows no control; order reflects latest upload; mobile drawer behaves the same.

## Uncertain

- Sorting uses each creator's latest **public** upload — a creator whose recent videos are unlisted/private will sort by their latest public one (or fall to the bottom). This matches what a subscriber can actually see, so it seems right, but flagging it.
