# Working Subscribe + real "My Podcasters" sidebar

## What you get

- Subscribe button on a channel page saves a real follow in the database and switches to a "Subscribed" state; clicking again unsubscribes.
- Subscriber count on the channel page shows the real number of followers (no more fake 4,377,092).
- Logged-out click on Subscribe opens the existing "Sign in to continue" Google popup.
- "My Podcasters" in the left sidebar lists the creators the logged-in user actually follows, with their real profile picture and name, each linking to that creator's channel page.
- Logged out or no follows: the "My Podcasters" section is hidden entirely (no fake names, no empty box).

## Database

New table `subscriptions`:
- who follows (the signed-in user) and which creator they follow, stored as the creator's permanent account ID
- the creator's channel name and avatar are kept only as display snapshots for the sidebar, refreshed from their podcasts
- one row per follower + creator account ID (no duplicate follows); follows survive channel renames because the name is never the key
- created timestamp for ordering the sidebar (most recent first)

Access rules: a signed-in user can see, add, and remove only their own follows. Follower counts are read through a public, count-only path so the number shows for visitors too, without exposing who follows whom.

## Technical notes


- Follows key on `(subscriber_id, creator_id)` with a unique constraint; `creator_id` is the creator's auth user id (the `user_id` already on `podcasts`). No FK to `auth.users`.
- The channel route is `/channel/$name`, so a public server fn resolves channel name → `creator_id` from that creator's public ready podcasts; all subscribe reads/writes then use the id. Renames don't affect existing rows.
- New server functions in `src/lib/subscriptions.functions.ts`:
  - `getChannelOwner` (public): channel name → `{ creatorId, channelName, channelAvatar }`
  - `toggleSubscription` (authenticated): insert or delete by `creator_id`, returns `{ subscribed }`
  - `getSubscriptionState` (authenticated): is the current user subscribed to this `creator_id`
  - `listMySubscriptions` (authenticated): `creator_id` + current channel name/avatar (freshest values from that creator's podcasts, falling back to the stored snapshot), newest first
  - `getSubscriberCount` (public, publishable-key client, `head`/`count` only, by `creator_id`)
- `src/routes/channel.$name.tsx`: Subscribe button becomes stateful via TanStack Query (`useServerFn` + mutation with invalidation); when `!isAuthenticated` it calls the existing `promptSignIn` flow instead of mutating. Subscriber count comes from the public count query. Styling: keep current white/foreground button for "Subscribe", muted/secondary style for "Subscribed".
- `src/components/vodsters/SideNav.tsx`: drop the `podcasters` placeholder import; query `listMySubscriptions` only when authenticated, render `Link to="/channel/$name"` rows using the creator's current display name, and hide the whole "My Podcasters" block (plus "Show more") when the list is empty or the user is logged out. Keeps the existing row markup and hover styles.
- Sidebar avatars fall back to the existing default avatar asset when a creator has none.
- Public counts need a narrow count-only read path for `anon`; per-follower rows stay restricted to the follower.

## From you

Nothing needed — the database change is applied through the usual approval step in the next message.
