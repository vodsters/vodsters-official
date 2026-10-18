# Notifications with the bell icon

Real notifications for comments, replies, and @mentions, shown in a dropdown panel from the bell icon on every page.

## What you'll see

- The bell in the top-right (home, watch, channel, Your podcasts) shows a small red badge with the number of unread notifications, up to "9+".
- Clicking the bell opens a dark dropdown panel titled "Notifications", styled like the reference: each row has the actor's current profile picture on the left, the message text, a relative timestamp ("3 days ago"), and a small 3-dot menu on the right.
- Messages: `@username commented: "…"`, `@username replied: "…"`, `@username mentioned you: "…"` with a short snippet of the comment text.
- Unread rows are visually distinct (subtle highlighted background plus a small dot); read rows are plain.
- Clicking a row goes to that podcast's watch page, scrolls to the comment and briefly highlights it, and marks that notification read.
- The 3-dot menu offers "Mark as read" (or "Mark as unread") and "Remove this notification".
- Opening the panel marks everything shown as read, so the badge clears.
- Empty state: "No notifications yet."

## When notifications are created

- Someone comments on your podcast → the podcast owner is notified.
- Someone replies to your comment → the comment author is notified.
- Someone @mentions your handle in a comment or reply → the mentioned user is notified.

Rules applied: you never get a notification for your own action; one notification per recipient per event (a reply that also @mentions the same person creates a single notification); only the recipient can ever read their notifications; each user keeps only their 30 most recent, older ones are removed automatically.

Names and pictures are not stored on the notification — they're looked up live from the actor's channel profile, so renames and new profile pictures always show correctly.

## Technical notes

- Migration: `public.notifications` (id, `user_id` recipient, `actor_id`, `type` enum `comment | reply | mention`, `podcast_id` → podcasts, `comment_id` → podcast_comments ON DELETE CASCADE, `snippet` text, `read` bool default false, created_at). GRANT SELECT/UPDATE/DELETE to `authenticated`, ALL to `service_role`; RLS enabled; all policies scoped to `auth.uid() = user_id` (no INSERT policy — rows are created by a trigger). Indexes on `(user_id, created_at desc)` and a partial index on unread rows.
- A `SECURITY DEFINER` AFTER INSERT trigger on `podcast_comments` fans out the notifications: resolves the podcast owner, the parent comment's author, and any `@handle` matches against `channel_profiles` (case-insensitive), de-duplicates recipients, skips the actor, inserts rows, then trims each affected recipient to their newest 30.
- `src/lib/notifications.functions.ts` (all `requireSupabaseAuth`, RLS-scoped to `context.userId`): `listMyNotifications` (joins actor display data from `channel_profiles`, returns snippet/type/ids/read/createdAt), `getUnreadCount`, `markNotificationsRead` (all or by ids), `setNotificationRead`, `deleteNotification`.
- `src/components/vodsters/NotificationsBell.tsx`: Radix dropdown rendered inside `TopBar`, TanStack Query keys `["notifications"]` / `["notifications","unread"]` via `useServerFn`, enabled only when authenticated (logged-out bell shows no badge and an inline "Sign in" prompt). Mutations invalidate both keys.
- Navigation: rows link to `/watch/$id?c=<commentId>`. `watch.$id.tsx` reads the `c` search param and passes it to `CommentSection`, which expands the parent thread if needed, scrolls the comment into view, and applies a temporary ring highlight.
- Timestamps use the existing `relativeTime` helper.

Nothing needed from you — no keys or external setup.
