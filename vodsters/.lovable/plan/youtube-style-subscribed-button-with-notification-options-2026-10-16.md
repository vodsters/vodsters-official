# YouTube-style "Subscribed" button with notification options

## What changes
- On channel pages and watch pages, "Subscribe" works as now. Once subscribed, the button shows "Subscribed" with a small arrow and opens a menu:
  - **All** (bell icon): get a notification in the bell when this channel publishes a new public video.
  - **None** (crossed-out bell icon): stay subscribed, no notifications from this channel.
  - **Unsubscribe**: removes the subscription (subscriber count updates as today).
- The button shows a bell for All and a crossed-out bell for None. A check mark shows the current choice in the menu.
- New subscriptions always start on **All**.
- Every existing subscription is set to **All** when this goes live.
- New notification in the bell: "[Channel] uploaded: "[Video title]"". Clicking it opens the video. It shows the channel's avatar, like other notifications.
- Each video sends this notification once, at the moment it becomes public and finished processing (the same moment the Discord post goes out). Private, still-processing or deleted videos send nothing. Editing a video later doesn't send it again.
- English and Spanish text for: All, None, Unsubscribe, and the new notification.

## Technical details
- Migration:
  - `ALTER TABLE subscriptions ADD COLUMN notify text NOT NULL DEFAULT 'all'` with check `notify IN ('all','none')`. The default makes every existing row and every new subscription "all".
  - Add an `UPDATE` RLS policy on `subscriptions` (subscriber may update their own row), plus a grant.
  - `ALTER TYPE notification_type ADD VALUE 'new_video'`.
- `src/lib/subscriptions.functions.ts`: `getSubscriptionState` also returns `notify`; new `setSubscriptionNotify({ creatorId, notify })` (auth required, only updates the caller's row). Unsubscribe uses the existing toggle.
- `src/lib/discord-announce.server.ts`: after the atomic once-only claim succeeds, and before the Discord post, insert one `new_video` notification per subscriber with `notify = 'all'` (actor = creator, podcast_id, snippet = title). This runs even when the Discord webhook is missing. It never throws, and only the newest 30 notifications per user are kept, the same limit comments use.
- New shared `SubscribeButton` component (dropdown menu, Bell / BellOff icons) used in `watch.$id.tsx` and `channel.$name.tsx`.
- `NotificationsBell.tsx` and `notifications.functions.ts`: handle the `new_video` type, with message text in `i18n.tsx`.
