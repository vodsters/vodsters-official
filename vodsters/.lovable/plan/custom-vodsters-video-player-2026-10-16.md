# Custom Vodsters video player

## What viewers will see
The watch page player gets new controls. Cloudflare's controls are no longer shown.

- **Progress bar:** thin, Vodsters orange, across the bottom of the player. It gets thicker on hover and has a round handle you can drag. It also shows how much of the video has loaded, and hovering shows the time at that spot.
- **Bottom left:** play/pause, a volume icon (a slider opens on hover; tapping the icon mutes on mobile), and the time shown as "0:03 / 11:38".
- **Bottom right:** a settings gear and fullscreen.
- **Settings menu:** a small dark menu that opens like the reference.
  - Speed: 0.5x, 0.75x, Normal, 1.25x, 1.5x, 2x.
  - Quality: Auto, plus every quality the video has (for example 1080p, 720p, 480p, 360p). Next to Auto, it shows the quality currently playing.
- **Center:** clicking or tapping the video plays or pauses it. A spinner shows while the video is loading.
- **Auto-hide:** while the video plays, the controls fade out after about 3 seconds. They come back when you move the mouse, or on the first tap on mobile. They stay visible while paused or while the menu is open. The cursor also hides in fullscreen.
- **Keyboard:** Space (or K) plays/pauses, Left/Right skip back/forward 5 seconds, Up/Down change the volume, F toggles fullscreen, and M mutes. The keys only work while you're not typing in a box like comments.
- **On a 360px-wide phone:** the volume slider is hidden (the icon just mutes), buttons are large enough to tap, and the menu fits inside the player. Fullscreen works on iPhone too.
- **Kept as it is now:** autoplay, the "Tap to unmute" fallback, remembered volume and mute choice, and one view counted when the video actually starts playing.
- **Videos still processing:** they keep showing the thumbnail with the "processing" state instead of the player, exactly as now.
- **English and Spanish labels:** Speed, Quality, Auto, Normal, Settings, Fullscreen, Play/Pause, Mute.

## Technical details
- Cloudflare's embedded player has no API for choosing quality. So the player becomes a normal browser video element that plays Cloudflare Stream's adaptive stream (`https://<subdomain>/<uid>/manifest/video.m3u8`), using the `hls.js` library. The video is still hosted and delivered by Cloudflare Stream.
- Safari/iOS plays the stream natively. There the Quality menu shows only Auto, because iPhones don't allow choosing a quality.
- `hls.js` is loaded only in the browser, after the page has loaded, so the page still renders on the server.
- `StreamPlayer.tsx` is rewritten:
  - Autoplay: try `play()`, and if the browser blocks it, mute and show the unmute button.
  - Remembered volume: the same saved setting, read and written as now, ignoring browser-forced mutes.
  - The video's `play` event still triggers `onPlay` once, for counting views.
  - Uses the existing thumbnail as the poster.
- New small control pieces live alongside it (progress bar, volume, settings menu). Colours come from the existing theme colours (primary orange). The overlay is a dark gradient so it reads well in both themes.
- `watch.$id.tsx` passes the subdomain, uid and poster instead of the iframe URL.
- Fallback: if adaptive streaming isn't supported at all, play the Cloudflare MP4/HLS address directly on the video element.
- Test at desktop width and 360px: autoplay, the unmute fallback, seeking, volume memory, speed, quality, fullscreen, keyboard shortcuts, and a view being counted.

## Note
If any of Cloudflare's security settings ever require signed video links, adaptive streaming would need them too. The videos are public today, so nothing changes.
