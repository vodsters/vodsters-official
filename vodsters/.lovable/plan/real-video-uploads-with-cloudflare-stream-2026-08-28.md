# Real video uploads with Cloudflare Stream

Goal: uploading a podcast in the popup sends the video file straight from the browser to Cloudflare Stream, shows real progress, and after "Post" the podcast appears in "Your podcasts" and plays on its watch page.

## What you need to give me from Cloudflare

I will ask for two values as secrets (they stay server-side, never in the browser):

1. **Cloudflare Account ID**
   - Log in at dash.cloudflare.com
   - Click **Stream** in the left menu (if it's your first time, enable Stream — it's a paid add-on, billed per minute stored/delivered)
   - On the Stream page the **Account ID** is shown in the right-hand sidebar. Copy it.

2. **Cloudflare API Token (Stream write access)**
   - Top-right profile icon > **Profile** > **API Tokens**
   - **Create Token** > **Create Custom Token**
   - Name it e.g. "Vodsters Stream"
   - Permissions: **Account** > **Stream** > **Edit**
   - Account Resources: your account
   - Continue > Create Token > copy the token (shown only once)

Optional, only if you want to restrict where videos can be watched: in Stream > **Settings** you can add allowed domains later. Not needed to start.

Once Stream is enabled and you paste those two values, uploads work end to end.

## What I will build

**Database (Lovable Cloud)**
- `podcasts` table: id, user_id, title, description, category, cloudflare_uid, thumbnail_url, duration_seconds, visibility (public/unlisted/private), status (uploading/processing/ready), views, created_at.
- Row-level security: everyone can read `public`/`unlisted` ready podcasts; a user can insert/update/delete only their own rows, and always sees their own.
- Grants for authenticated + anon read.

**Upload flow (popup)**
- Step 1 (drag/drop or Select files): the app asks the server for a Cloudflare **one-time direct upload URL**, then uploads the file from the browser directly to that URL. Progress bar reflects real bytes sent (browser upload events), replacing the fixed "Uploading 60%". Cancel/close aborts the upload.
- Step 2 (Details): title prefilled from the filename, description, category, optional custom thumbnail. "Post" is disabled until the upload reaches 100%, then saves the podcast row with the Cloudflare video ID and closes the popup; the new row appears immediately in "Your podcasts".
- Custom thumbnails are stored in a Lovable Cloud storage bucket; if none is chosen, Cloudflare's auto-generated thumbnail is used.

**Your podcasts page**
- Reads the signed-in user's real rows from the database (thumbnail, duration, visibility, date, views, comments) and shows a "Processing" state until Cloudflare finishes encoding. Empty state when nothing uploaded yet. Existing demo rows stay only as the fallback sample content on the home grid.

**Watch page**
- For a real uploaded podcast, the player becomes the Cloudflare Stream player using the saved video ID; the sign-in gate on play stays for logged-out visitors. Demo/placeholder episodes keep their current thumbnail-plus-play-button behaviour.

## Technical notes

- Server functions (`createServerFn`) handle: create direct-upload URL (Stream `/direct_upload`, auth-required), poll video status/duration, and delete a video. The Cloudflare token is read inside the handler only — the file itself never passes through the app server.
- Browser upload uses `XMLHttpRequest` `upload.onprogress` (fetch cannot report upload progress) POSTing the file to the returned one-time URL.
- `maxDurationSeconds` and a `requireSignedURLs: false` default are set on the direct upload; uploads are scoped with metadata containing the uploader id.
- Playback via `https://customer-<code>.cloudflarestream.com/<uid>/iframe`, using the customer subdomain returned by the API and stored with the row.
