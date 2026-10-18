# Channel customization step 2: banner + profile picture

Let creators upload their own channel banner and profile picture, stored securely and shown everywhere their avatar appears.

## What the owner sees

- **Banner**: a small pencil button in the top-right corner of the banner, visible only to the channel owner. Clicking it opens the file picker; after choosing an image it uploads, saves, and the new banner appears immediately.
- **Profile picture**: the owner can click their circular profile picture to pick a new image. Hovering shows a subtle "change photo" overlay. Visitors clicking it do nothing.
- Both show a brief uploading state and an error toast if the file is invalid (images only, max ~5 MB).

## Defaults

- No custom picture uploaded: keep using the Google account photo (current behaviour).
- No custom banner uploaded: keep the current placeholder banner.

## Where the new picture appears

Once uploaded, the custom picture replaces the Google photo on:

- the creator's channel page
- their podcast cards on the home page and channel page
- their podcasts' watch pages (channel row)
- the "My Podcasters" sidebar for followers
- anywhere else a creator avatar is rendered

This works by resolving avatars from the creator's channel profile (keyed to their permanent account ID) and falling back to the stored Google photo when no custom image exists.

## Permissions

Everyone can view banners and pictures. Only the owner can upload or replace their own, enforced both in the UI and on the server/storage rules.

## Technical notes

- **Database**: add `avatar_url` and `banner_url` (text, nullable) to `channel_profiles`. Existing policies already allow public read and owner-only write.
- **Storage**: create a private `channel-images` bucket with owner-only write policies on `storage.objects` scoped to a `{user_id}/...` path prefix, mirroring the podcast thumbnail setup. Serve images through a new public read route `src/routes/api/public/channel-images/$.ts` that downloads via the admin client and caches immutably (same shape as the existing thumbnails route). Files are named with a timestamp so replacements bust the cache.
- **Server functions** (in `src/lib/channel-profile.functions.ts`): extend the profile type/select to carry `avatarUrl`/`bannerUrl`, and add `updateMyChannelImage` (authenticated) that validates the storage path belongs to the caller's user ID and writes `/api/public/channel-images/<path>` to the matching column.
- **Upload path**: the browser uploads directly to the bucket with the authenticated Supabase client (`{userId}/avatar-<ts>.<ext>` / `{userId}/banner-<ts>.<ext>`), then calls `updateMyChannelImage`.
- **Avatar resolution everywhere**: add a public server function that returns `{ userId -> avatarUrl }` for a set of creator IDs from `channel_profiles`, and use it in the home feed, channel page, watch page and sidebar to override `podcasts.channel_avatar` / `subscriptions.channel_avatar` when a custom avatar exists. Query keys are invalidated after an upload so UI refreshes without a reload.
- `channel.$name.tsx` gets the owner-only pencil overlay on the banner and a click-to-change avatar; both hidden for non-owners.

Nothing is needed from you — no Google or external setup for this step.
