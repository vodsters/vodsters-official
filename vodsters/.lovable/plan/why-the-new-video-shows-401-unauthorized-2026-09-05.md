# Why the new video shows "401 unauthorized"

## What I found

The upload finished perfectly — the video is fully processed and playable on Cloudflare's side (100%, 22:37 long). The problem is a permission flag on the video itself.

- The new video is marked **"requires a signed token to view"**. Nothing in the app creates such a token, so every request from the player is rejected with 401. I confirmed this directly: the video's page and its stream both return 401, while the older "Welcome to Vodsters" video (which is *not* marked that way) returns 200.
- Processing timing is **not** the cause: the record correctly says "ready", duration and thumbnail are saved, and the video reports 100% complete.
- Why the flag got set: when we switched phone/large uploads to the new resumable (chunked) method, the upload request passes along a list of settings including "require signed URLs: false". In that chunked upload format, Cloudflare treats that setting as a simple on/off marker — merely mentioning it turns it **on**, and the "false" value is ignored. The old single-request upload method sent settings in a different format where "false" was respected, which is why only videos uploaded since the switch are affected.

## The fix

1. Stop sending that setting in the chunked upload request, so newly uploaded videos are public to view like before.
2. Repair the already-affected video (and any other upload made since the switch) by turning the flag off on Cloudflare, so it plays immediately without re-uploading.
3. Add a safety net: right after an upload is registered, verify the video is publicly viewable and clear the flag if it somehow got set, so a single bad setting can never silently break playback again.

No database changes are needed, and the player code stays as it is.

## Technical notes

- `createResumableUpload` in `src/lib/cloudflare-stream.server.ts` builds `Upload-Metadata` with `requiresignedurls <base64 "false">`. Per Cloudflare's tus implementation, `requiresignedurls` is a valueless boolean flag: presence enables it. Remove the entry entirely.
- Repair path: `PATCH /accounts/{id}/stream/{uid}` with `{"requireSignedURLs": false}` for affected uids (uploads created after the tus switch), run once.
- Safety net: in `createPodcast` (`src/lib/podcasts.functions.ts`), after fetching video details, read `requireSignedURLs` from the Cloudflare response and PATCH it to `false` when true. Requires exposing that field from `getVideoDetails`.
- Verification: `curl -o /dev/null -w '%{http_code}' https://<customer-subdomain>.cloudflarestream.com/<uid>/manifest/video.m3u8` should return 200 for the repaired video, plus a real upload end-to-end check that the new video's `requireSignedURLs` is `false`.
