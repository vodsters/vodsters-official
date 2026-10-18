# Why the upload showed "Not Found" at the processing step

Nothing changed yet — findings only.

## What the error actually is

That message is not an upload failure. It comes from the **Post** step: when Post is pressed, the app asks Cloudflare about the video it just sent. "Not Found" means the video no longer existed on Cloudflare at that moment.

## The most likely cause: the video was deleted by our own length check

The Post flow reads the video's length from Cloudflare and, if it is under 10 minutes, deletes the video and rejects the post. The problem is when that length is read.

The Post button becomes available the instant the file finishes sending — before Cloudflare has finished processing it (the screenshot shows exactly that: "Queued for processing…"). While a video is still queued/processing, Cloudflare does not report a real length yet; it can report a placeholder value instead of "unknown". Our check treats any reported number below 10 minutes as "too short", so it deletes the video.

That produces this sequence:

```text
file finishes sending  ->  still "Queued for processing"
press Post             ->  length not real yet -> video deleted, rejection shown
press Post again       ->  video is gone       -> "Not Found"
```

The creator's video did eventually post (a re-upload, same title with extra "!"), which fits: first attempt destroyed the video, second attempt from scratch worked. On a slow phone connection processing lags well behind sending, so the window where Post is pressed too early is much wider — which is why it only hits some people.

## The second contributing issue

Post stays enabled after a failed attempt while still pointing at the old video id, so a second tap always talks to something that may already be deleted, and the raw technical wording ("Cloudflare Stream error: Not Found") is shown to the creator.

## What I did NOT find

- No sign of an interrupted upload leaving a half-created video behind in this case: the app had already successfully queried the video (it displayed "Queued for processing"), so the id was valid until something removed it.
- The resume logic reuses the same upload session rather than creating a stray second video, so duplicate/orphan ids are not the trigger here.
- No scheduled cleanup job is registered in the database, so the abandoned-upload sweeper is not what deleted this video.

## Proposed fix (for your approval, not applied)

1. Only allow Post once Cloudflare reports the video as ready, so length is never read from a half-processed video. Until then the button stays disabled with "Processing…".
2. Treat "no real length yet" as unknown rather than as a short video: never delete on a length that isn't final; when the length can't be determined, keep the video and check again instead of destroying it.
3. If a post attempt fails, stop offering Post against a video id that may be gone, and show a plain message ("This upload can no longer be posted — please upload again") instead of the Cloudflare wording.

No upload, playback, or verification rules change: the 10-minute minimum stays exactly as it is, it just gets applied to a final length instead of a provisional one.
