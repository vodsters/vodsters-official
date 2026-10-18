# Remember each viewer's volume

## What changes
- When a viewer changes the volume or mutes/unmutes, the choice is saved on their device.
- Every video after that (and after reloading the site) starts at the saved volume and mute state.
- Nothing saved yet: player starts at its current default (full volume, sound on).
- Viewer chose mute: next video starts muted, with no "Tap to unmute" button.
- "Tap to unmute" only appears when the browser blocked sound on a video the viewer wanted with sound. Tapping it unmutes and saves "sound on".
- A browser-forced mute is never saved as the viewer's choice.

## Technical details
- File: `src/components/vodsters/StreamPlayer.tsx` only.
- Store `{ volume: 0..1, muted: boolean }` in localStorage key `vodsters:player-volume`, read on mount (client-only).
- Before `play()`: apply saved `volume` and `muted` via the Stream SDK. If saved muted, play muted and skip the unmute button.
- Listen to the SDK `volumechange` event; save `player.volume`/`player.muted`, but ignore events while the forced-mute fallback is active (a flag set when we mute due to autoplay rejection, cleared when the viewer unmutes via the button or the player controls).
- Extend the `StreamApi` type with `volume` and the event name.
