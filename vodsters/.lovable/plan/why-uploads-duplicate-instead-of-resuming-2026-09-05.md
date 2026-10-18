# Why uploads duplicate instead of resuming

Findings only — nothing changed yet.

## What is actually happening

1. **The upload session is never remembered, so a retry always starts over.**
   Every time an upload begins, the app asks Cloudflare for a brand-new upload
   session, then hands that address to the chunked uploader. That address is
   only kept in memory for the life of the open dialog. It is never written to
   the browser's storage and never re-used.

   Result: the chunked uploader can only resume while the page stays open and
   the upload object stays alive. The moment that is lost — the user taps
   "try again", the phone reloads the page, the browser discards the tab in the
   background, or the app is reopened — the app requests a *new* Cloudflare
   session and sends the file from byte zero. The old half-uploaded video stays
   behind on Cloudflare as "Pending Upload". Two or three attempts on a bad
   phone connection therefore leave two or three stuck copies.

2. **Retries are unlimited and never give up on a dead session.**
   The uploader is told to retry *every* failure, including the case where
   Cloudflare has already expired or closed that session. It keeps retrying an
   address that can never accept more bytes, shows "Connection lost — retrying",
   and eventually surfaces a generic failure. The user's natural response is to
   start again — which creates yet another session (see point 1).

3. **Cleanup only runs in the one narrow case where it is not needed.**
   The half-finished Cloudflare video is deleted only when the user closes the
   upload dialog in that same tab. If the browser is closed, the tab is killed,
   the phone locks and the page is discarded, or the user simply navigates away,
   no cleanup call is ever made. Nothing on the server side ever revisits those
   abandoned videos either.

4. **Nothing on our side times out or finalises a stalled upload.**
   A podcast row is only created after the file reaches 100%. So a stalled
   upload never becomes a record in the app at all — it only exists on
   Cloudflare, in "Pending Upload"/"in progress", where it sits until
   Cloudflare's own expiry. There is no sweeper that lists incomplete videos
   and removes ones older than a threshold, and no server-side check that
   marks an upload as failed.

5. **Chunk size makes mobile failures more likely.**
   The file is sent in 50 MB pieces. On a phone connection, a single dropped
   piece means those 50 MB are re-sent from the start of the piece, which
   greatly increases the chance of hitting the retry path in the first place.

## Where each behaviour lives

- `src/components/vodsters/UploadDialog.tsx` — session created per attempt
  (`getUploadUrl` inside `startUpload`), address held only in a local variable,
  `onShouldRetry: () => true` with no cap, `chunkSize: 50 * 1024 * 1024`, no
  fingerprint/`storeFingerprintForResuming`, cleanup only via `handleOpenChange`
  → `abortAndCleanup`, no `pagehide`/`visibilitychange` handling.
- `src/lib/cloudflare-stream.server.ts` — `createResumableUpload` mints a fresh
  Cloudflare video and `Location` on every call; `deleteVideoIfOwner` is the
  only deletion path and is caller-driven.
- `src/lib/stream.functions.ts` — `createUploadUrl` (new session per call),
  `cancelUpload` (client-triggered only). No "list incomplete uploads" or
  expiry function exists.
- `src/routes/your-podcasts.tsx` — polls only rows that already exist in the
  database, so it can never see or clear a stalled Cloudflare upload.

## Fix directions (for a later approval, not implemented)

1. Persist the upload session (video id + upload address + file
   name/size/last-modified fingerprint) in the browser, and on a new attempt with
   the same file, resume that address instead of asking for a new one — asking
   Cloudflare for the current offset first.
2. Stop retrying when the session is genuinely gone (permanent status codes),
   and in that case discard the stored session and clearly tell the user the
   upload must restart, deleting the dead video.
3. Reduce chunk size for small screens/slow connections (e.g. 10–20 MB) so a
   dropped chunk costs less.
4. Add best-effort cleanup on page hide, plus a scheduled server-side sweep that
   deletes Cloudflare videos still in "pending upload" after a set age, so
   abandoned attempts cannot accumulate.
5. Optionally show in-progress uploads in "Your podcasts" with a resume/cancel
   control, instead of them being invisible until complete.
