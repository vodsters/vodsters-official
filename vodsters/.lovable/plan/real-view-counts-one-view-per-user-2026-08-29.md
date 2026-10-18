# Real view counts (one view per user)

Make the view number on every podcast a real count of unique logged-in viewers, starting from 0.

## How it will work

- A view is recorded the moment a signed-in user actually starts playback on the watch page (the player loads), not when the page is opened.
- Each user account can only ever add one view per podcast. Replays, refreshes and revisits do nothing.
- The stored count on the podcast is updated automatically whenever a new unique viewer is recorded, so the same real number shows on the watch page, home feed, channel page and Your Podcasts — no extra work per screen.
- Logged-out visitors can't play, so they never affect the count.

## Database

New table `podcast_views`:
- podcast reference, viewer's permanent account id, timestamp
- uniqueness on (podcast, viewer) so duplicates are impossible at the database level
- access rules: signed-in users may record only their own view and read only their own rows; nobody can edit or delete views
- a trigger keeps the existing `views` number on the podcast in sync (increments it when a new unique view row is inserted)
- existing `views` values are reset to 0 so counts start from real data

## App changes

- New `src/lib/views.functions.ts` with an authenticated `recordView` server function: inserts the view row, ignores the conflict when the user has already viewed that podcast, and returns quietly.
- `src/routes/watch.$id.tsx`: when playback starts (the existing `handlePlay` path for signed-in users), call `recordView` once, then refresh the podcast data so the displayed count updates immediately.
- Home, channel and Your Podcasts pages already read the podcast's `views` field, so they show the real number with no UI change.

## Notes

- Design and layout stay exactly as they are.
- Nothing needed from you.
