# Real likes and dislikes on the watch page

Replace the fake like/dislike numbers with real counts stored in the database, one vote per user per podcast, tied to the user's permanent account ID.

## Behavior

- Counts start at 0 and show the real number of likes and dislikes for that podcast.
- Logged-in user clicks like: like recorded, icon turns blue, count +1.
- Clicks like again: like removed, icon normal, count -1.
- Clicks dislike while like is active: the like is swapped for a dislike (like count -1, dislike count +1). Same the other way around.
- Only one of like/dislike can be active per user per podcast.
- Logged-out user clicks either button: the existing "Sign in to continue" Google popup opens; no vote is recorded.
- Existing icons and styling stay exactly as they are.

## Database

New table `podcast_votes`:

- `podcast_id` — which podcast the vote is for
- `user_id` — the voter's permanent account ID
- `value` — like or dislike
- created/updated timestamps
- Unique on (podcast_id, user_id) so a user can never have two votes on the same podcast.

Access rules:

- Anyone (including logged-out visitors) can read votes, so the public counts render on the watch page.
- A logged-in user can add, change, or remove only their own vote; nobody can write a vote on someone else's behalf.

## Technical notes

- Migration creates `public.podcast_votes` with a `vote_value` enum (`like`/`dislike`), FK to `public.podcasts(id) on delete cascade`, `user_id uuid not null`, unique `(podcast_id, user_id)`, index on `podcast_id`, grants (`select` to anon + authenticated, insert/update/delete to authenticated, all to service_role), RLS enabled, and policies scoping writes to `auth.uid() = user_id`. Reuses `update_updated_at_column()` trigger.
- New `src/lib/votes.functions.ts`:
  - `getVoteCounts` (public, publishable client) → `{ likes, dislikes }` via two head-count queries.
  - `getMyVote` (`requireSupabaseAuth`) → `{ value: "like" | "dislike" | null }`.
  - `setMyVote` (`requireSupabaseAuth`, input `{ podcastId, value: "like" | "dislike" | null }`) → upsert on conflict `(podcast_id, user_id)` when a value is given, delete the row when `null`. Uses `context.userId`, never client-supplied IDs.
- `src/routes/watch.$id.tsx`: replace local `vote` state and hardcoded `13,699` / `276` with React Query — `["votes", podcastId]` for counts and `["myVote", podcastId]` when signed in — plus a `useMutation` calling `setMyVote` that invalidates both keys. Handlers open the existing sign-in dialog when there is no session, mirroring how the Subscribe button already works. Counts formatted with the existing number formatter.

## From you

Nothing needed — this uses the existing backend and login.
