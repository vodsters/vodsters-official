# Why mobile uploads fail with "Network error during upload"

## What I checked (no changes made)

**1. Is there a maximum file size limit?**
- Nothing in the app sets one. The only upload rule is the minimum length (20 minutes) in `src/lib/upload-rules.ts`.
- But the upload method itself has a hard ceiling: the video is sent to Cloudflare Stream's *one-time direct upload URL* as one single POST with the whole file attached (`src/components/vodsters/UploadDialog.tsx`, the `XMLHttpRequest` block). That endpoint accepts a maximum of **200 MB per single request**. Anything bigger is rejected mid-transfer, which surfaces in the app as the generic "Network error during upload".
- A 20+ minute podcast recorded on a phone is very often well over 200 MB (phone cameras write far larger files than a desktop export), so this alone explains "works on desktop, fails on mobile".

**2. Is there a request timeout on the upload endpoint?**
- No timeout is set anywhere in our code, and the file never passes through our own server, so our server limits are not involved. The upload URL is created by `src/lib/stream.functions.ts` (`createUploadUrl`, max duration 6 hours) and the bytes go browser → Cloudflare directly.
- Cloudflare's one-time upload URL is valid for a limited window, and mobile networks are slow enough that a large file can still be transferring when the link expires or the connection drops. Either case also lands in the same generic error.

**3. Is the upload chunked/resumable?**
- No. It is one single, unresumable request. There is no retry, no resume, and no handling for the phone locking, the browser tab going to the background, or switching from Wi-Fi to mobile data — all of which kill the request instantly. Desktop uploads rarely hit those conditions.

## Conclusion

Three compounding causes, all in the same place — the single-request upload in the upload popup:
1. Files over 200 MB cannot succeed at all through this method.
2. Slow mobile connections risk the upload link expiring before the transfer completes.
3. Any interruption (screen lock, network switch, brief signal loss) fails the whole upload with no resume.

The error message is also misleading: every failure reason shows as "Network error during upload".

## Proposed fix (for your approval, not yet applied)

- Switch the browser upload to Cloudflare Stream's **resumable (tus) upload**, which splits the file into chunks and retries/resumes after interruptions. This removes the 200 MB ceiling and survives mobile network drops and screen locks.
- Keep the real progress bar, cancel behaviour, the 20-minute minimum check, and the founder bypass exactly as they are.
- Replace the generic "Network error during upload" with specific messages (file too large, connection lost and retrying, upload link expired) so failures are understandable.
- Add automatic retry of failed chunks, plus a "resume" state instead of restarting from zero.

## Technical notes

- `createUploadUrl` in `src/lib/stream.functions.ts` would create a tus upload session (`POST /stream?direct_user=true` with `Tus-Resumable` / `Upload-Length` headers) and return the returned `Location` URL plus the media id; the Cloudflare token stays server-side as today.
- The client would use `tus-js-client` against that URL with a chunk size of 50 MB (Cloudflare requires a multiple of 256 KiB and ≥5 MB), `retryDelays` configured, and progress from tus's `onProgress`.
- `cancelUpload` / `deleteVideoIfOwner` cleanup in `src/lib/cloudflare-stream.server.ts` keeps working unchanged, keyed on the media id.
