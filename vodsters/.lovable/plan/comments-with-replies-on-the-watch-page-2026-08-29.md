# Comments with replies on the watch page

Add a threaded comment section under the video and description, using real data tied to each user's permanent account ID.

## What you'll see

- Under the description: a header like "5 Comments", a write-a-comment box, then the list of comments, newest first.
- Anyone (logged out included) can read all comments and replies.
- Posting, replying, editing, or deleting requires sign-in. A logged-out user clicking into the box, or pressing Comment/Reply, gets the existing "Sign in to continue" Google popup.
- Each comment shows the author's profile picture, channel name, @handle, the text, and "3 hours ago". Name and picture link to that person's channel page.
- Each comment has a "Reply" action and, when it has replies, a "N replies" toggle that expands the indented reply list (one level deep).
- On your own comments and replies only: a small 3-dot menu with Edit and Delete. Edit turns the text into an inline editable box with Save/Cancel; edited items show a subtle "(edited)" mark.
- Deleting a comment that has replies removes it along with its replies, after a confirmation prompt so it isn't accidental. Deleting a reply removes only that reply and updates the counts.
- Empty state: "No comments yet. Be the first to comment."

## Database

New table `podcast_comments`:

- links to the podcast, and to the author by permanent account ID
- `parent_id` pointing at another comment for replies (empty for top-level comments)
- comment text, created/updated timestamps, an edited flag

Access rules:

- Anyone, signed in or not, can read comments on podcasts that are public and finished processing.
- Signed-in users can create comments as themselves.
- A user can edit or delete only their own comments; replies to a deleted comment are removed with it.
- Text is limited to 2000 characters; empty/whitespace-only comments are rejected.

Names and pictures are never stored on the comment: display info is looked up live from each author's channel profile, so renames and new profile pictures show up everywhere automatically.

## Technical notes

- Migration: `public.podcast_comments` (id, podcast_id → podcasts, user_id, parent_id → self ON DELETE CASCADE, body text, created_at, updated_at, edited bool), GRANTs (`SELECT` to anon + authenticated, `INSERT/UPDATE/DELETE` to authenticated, ALL to service_role), RLS enabled, policies: public SELECT restricted via an EXISTS check on ready/Public podcasts; INSERT/UPDATE/DELETE scoped to `auth.uid() = user_id`; `updated_at` trigger; indexes on `(podcast_id, created_at desc)` and `(parent_id)`. A trigger validates replies are one level deep (parent must have null `parent_id`).
- `src/lib/comments.functions.ts`:
  - `listPodcastComments` — public (publishable server client), returns top-level comments each with their replies plus author display data joined from `channel_profiles`; falls back to podcast `channel_name`/`channel_avatar`, then "Vodsters user".
  - `addComment`, `updateComment`, `deleteComment` — `requireSupabaseAuth`, RLS-scoped by `context.userId`; zod-validated input.
- `src/components/vodsters/CommentSection.tsx` (+ small `CommentItem`) using TanStack Query with key `["comments", podcastId]`; mutations invalidate that key. Reuses `relativeDate`, Radix dropdown-menu, Button, Textarea, and the existing `SignInDialog` via a callback from `watch.$id.tsx`.
- Rendered in `watch.$id.tsx` below the description block, above/left of the Up Next column; passes `podcastId`, `useAuth()` state, and `onRequireSignIn`.
- Author links go to `/channel/@handle` when a handle exists, otherwise the legacy `/channel/$name` route.

Nothing needed from you — no keys or external setup.
