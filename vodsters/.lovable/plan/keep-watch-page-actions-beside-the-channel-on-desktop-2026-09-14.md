# Keep watch-page actions beside the channel on desktop

## Confirmed cause

The channel block and action block currently sit in one `flex flex-wrap` row with `justify-between` and a 16px gap. Both blocks use their natural content width, so the browser moves the entire action block to the next line whenever their combined width exceeds the video column.

At a 1280px viewport, the sidebar and two-column watch layout leave the video column about **556px** wide. In the current unsubscribed state:

- Channel + avatar + Subscribe: about **251px**
- Views + like + dislike + Share + menu: about **313px**
- Required gap: **16px**
- Total required width: about **580px**

That already exceeds the available width by about 24px, and the live page confirms it wraps. Before Share was added, the action block was substantially narrower and fit. The **Share button is therefore the change that crossed the threshold**. The “Subscribed” label, bell icon, and wider button increase the left block further, so the subscribed state makes the same problem worse, but it is not the sole cause.

This occurs particularly at the desktop `xl` layout, where the video area is fixed to 56% beside “Up next.” At narrower widths, “Up next” moves below and the video area becomes wider; on mobile, wrapping is intentional.

## Fix

Update the channel/action row only at the desktop two-column breakpoint:

- Keep the existing wrapping flex layout below `xl`, preserving the current mobile and tablet behaviour.
- At `xl`, switch the row to a two-column grid: `minmax(0, 1fr)` for channel details and `auto` for the fixed action group.
- Make the channel side shrink safely with `min-w-0`, while keeping the avatar and Subscribe/Subscribed button intact.
- Allow an unusually long channel name to truncate rather than pushing the action group onto a second line.
- Keep the action group `shrink-0` so views, votes, Share, and the menu remain together on the right.
- Do not change button labels, spacing inside the action group, subscription behaviour, or the desktop video/“Up next” column proportions.

## Verification

Check the watch page at the desktop widths where the issue occurs, including 1280px, in both Subscribe and Subscribed states. Confirm the two groups share one line and do not overlap. Also check tablet and phone widths to confirm the row can still wrap naturally there.

## Files touched

- `src/routes/watch.$id.tsx` — responsive row layout and safe channel-name shrinking only.

No data, authentication, subscriptions, voting, sharing, playback, or translation files will change.

## Uncertain / edge case

A very long channel name may be shortened with an ellipsis at desktop widths to protect the full action row. The complete name remains available on the linked channel page; ordinary channel names should remain fully visible.
