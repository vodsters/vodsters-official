# Fix: views not counted when moving between videos via "Up next"

## What's happening (confirmed)

The watch page records a view only inside the play-button click handler, and it keeps a
"already recorded" flag plus a "player is open" flag in component state.

When someone clicks a video in "Up next", the page does not rebuild from scratch — only the
video id changes. Two consequences:

- The player stays open, so the new video starts playing immediately, but the play handler
  never runs again, so no view is recorded for the new video.
- The "already recorded" flag still refers to the previous video, so it also blocks recording.

That is exactly the reported bug.

## The fix

When the video id changes while the player is already open:

- reset the "already recorded" flag for the new video
- record a view for the new video right away (its playback has started)
- keep the player open so autoplay behaviour is unchanged

If the player was not open (someone arrives from a link), nothing changes: the view is still
recorded when they press play.

Deduplication is untouched: the same account or the same browser still counts only once per
video, so refreshes and replays never double-count.

## Technical detail

In `src/routes/watch.$id.tsx`:

- Extract the existing record-a-view logic from `handlePlay` into a stable callback
  (`recordViewOnce`) that keeps using the current `viewRecorded` ref, the signed-in vs
  anonymous split, the history invalidation and `router.invalidate()`.
- Add a `useEffect` keyed on `episode.id` that resets `viewRecorded.current = false` and,
  when `playing` is true, calls `recordViewOnce()`.
- `handlePlay` keeps setting `playing` and calling `recordViewOnce()`.

No changes to playback, upload, the server functions, or the database rules.
