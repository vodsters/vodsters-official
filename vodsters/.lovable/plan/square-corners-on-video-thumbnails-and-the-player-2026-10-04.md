# Square corners on video thumbnails and the player

## What changes for people
- Every video thumbnail on the site gets sharp, square corners: home feed, category view, Up next, search results, channel pages, history, subscriptions and Your videos.
- The video player on the watch page, and the cover image shown before a video plays, also get square corners.
- Nothing else changes: the 16:9 shape, sizes, duration badge, zoom on hover and player controls stay the same. Avatars, buttons and the small duration badge keep their current rounding.

## Technical details
Remove only the rounding class from the thumbnail and player wrappers:
- `src/components/vodsters/EpisodeCard.tsx` line 11: drop `rounded-xl`. This card is used on home, category, Up next, channel, history and subscriptions.
- `src/routes/search.tsx` result thumbnail link: drop `rounded-lg`.
- `src/routes/your-videos.tsx` line 289 thumbnail: drop `rounded-md`.
- `src/routes/watch.$id.tsx` line 475 (player wrapper) and line 489 (cover before playback): drop `rounded-2xl`.
- Check at 1280 and 360 that the corners are square and the layout is unchanged.
