# Channel customization — Step 1 (text fields)

Creators can edit their channel name, handle, description, and up to 3 links. Banner and profile picture stay untouched.

## What you'll see

- On your own channel page, a "Customize channel" button with a pencil icon appears on the right side, above the description. Visitors never see it.
- Clicking it opens a "Customize channel" popup styled like the upload popup, with fields for Name, Handle, Description, and 3 Link fields, pre-filled with your current values.
- Save applies changes immediately on the channel page; X closes without saving.
- Handles are unique. If the handle is taken, the popup shows an inline error ("That handle is already taken") and nothing is saved. Handles are normalized to lowercase letters, numbers, underscores and dots.
- Channel URLs use the handle: `/channel/@yourhandle`. Every creator link (home cards, watch page, sidebar, profile menu "My Channel") points to the handle.
- Old name-based links keep working: if a URL doesn't match a handle, we fall back to matching the channel name and show the channel.

## Data

New `channel_profiles` table, one row per creator, tied to the permanent account ID:

- `user_id` (primary key, the creator's account ID)
- `display_name`
- `handle` (unique, case-insensitive)
- `description`
- `link_1`, `link_2`, `link_3`
- timestamps + update trigger

Access rules: anyone can read channel profiles (they're public channel info); a creator can create and edit only their own row. Uniqueness enforced by a unique index on the lowercased handle, so a save with a taken handle fails at the database level too.

The migration also backfills a row for every existing creator, generating a starting handle from their current channel name (letters/numbers only, lowercased, with a numeric suffix if it collides).

## Technical notes

- `src/lib/channel-profile.functions.ts`:
  - `getChannelProfileByHandle` (public read; falls back to resolving by `podcasts.channel_name` when no handle matches, and returns the owner's profile)
  - `getMyChannelProfile` (authenticated; creates a default row from the user's Google name if missing)
  - `updateMyChannelProfile` (authenticated; Zod-validated handle pattern `^[a-z0-9._]{3,30}$`, http/https link validation, maps unique-violation `23505` to a friendly "handle taken" error, always writes with `user_id = context.userId`)
- `src/routes/channel.$name.tsx`: param is treated as handle (leading `@` stripped). Loads the channel profile, renders real name, `@handle`, description (expandable, placeholder text removed), and only the links the creator filled in. Owner-only "Customize channel" button opens the new dialog.
- New `src/components/vodsters/CustomizeChannelDialog.tsx` mirrors `EditPodcastDialog` styling: labeled inputs, textarea, three link inputs, error text, Save button with pending state, and query invalidation on success.
- Link updates to handle-based URLs: `src/components/vodsters/EpisodeCard.tsx`, `src/routes/index.tsx`, `src/routes/watch.$id.tsx`, `src/components/vodsters/SideNav.tsx`, `src/components/vodsters/TopBar.tsx` ("My Channel"). Podcast listing/subscription functions return the creator's handle alongside `channel_name` so cards can link correctly; follows, votes, views and podcast ownership continue to key on the account ID and are unaffected by renames.

Nothing needed from you.
