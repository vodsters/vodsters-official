# Autoplay on the watch page

## What changes for viewers
- Opening a watch page shows the video player right away and starts playing. The thumbnail with the big play button no longer appears first.
- If the browser lets it, the video plays with sound.
- If the browser blocks sound (common when opening a link from Discord or a text message), the video still starts playing, but muted, and a clear "Tap to unmute" button appears over the top-left of the player. Tapping it turns sound on and the button goes away. Spanish: "Toca para activar el sonido".
- Moving to another video from "Up next" also starts the new video right away, with the same rule.
- Videos still processing (no player yet) keep showing the thumbnail as now.
- A view is still counted once per video, now when playback actually starts instead of on the play-button click.

## Technical details
- `src/routes/watch.$id.tsx`: drop the `playing` state gate; render the Cloudflare Stream iframe whenever `streamUid` exists, with `autoplay=true`.
- Load Cloudflare's Stream Player SDK (`embed.cloudflarestream.com/embed/sdk.latest.js`) client-side only, attach it to the iframe, and call `play()`. If the promise rejects (autoplay blocked), set `muted = true` and call `play()` again, then show the unmute overlay. Unmute button sets `muted = false` (user gesture, so allowed).
- Listen for the player's `play` event to call `recordViewOnce()`; keep the existing per-video reset.
- Add `allow="autoplay"` (already present) and a key on the iframe per video id so state resets on navigation.
- Add EN/ES label `watch.tapToUnmute` in `src/lib/i18n.tsx`.
- Server-rendered metadata and thumbnail-based share images stay unchanged.
