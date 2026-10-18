# Search engine setup for Vodsters videos and channels

Nothing changes visually. Everything below is written into the page as it is first sent to the browser, so Google reads it without running any scripts.

## 1. Watch pages
- Title: "[Video title] — [Channel name] | Vodsters" (already in this format; kept).
- Description: shortened from about 200 to about 155 characters of the video description, with the current fallback text when a video has no description.
- Canonical address: https://vodsters.com/watch/[id] (already there; kept).
- New video details block (VideoObject) containing the name, description, thumbnail, upload date, duration (for example PT1H2M5S), embed address of the player and view count.
- Videos that are not public, or not finished processing: no video details block, and the page is marked "do not index". Private and deleted videos already show "not found" with "do not index"; the same rule now also covers unlisted and still-processing videos.

## 2. Channel pages
- Title "[Channel name] — Vodsters" and a description taken from the channel bio (about 155 characters), falling back to "Watch videos from [name] on Vodsters."
- Uses the real channel name from the profile, not the web address.
- Canonical address https://vodsters.com/channel/[handle], plus a share address (og:url).
- Unknown channels are marked "do not index".

## 3. Sitemap at /sitemap.xml
- Generated fresh on each request, so added or removed videos show up automatically (cached for about an hour).
- Lists: the home page, every channel that has at least one public video, and every public, ready video.
- Each entry has a last-updated date (the newest video date for channels, the upload date for videos).
- Watch entries include video details in Google's video sitemap format: thumbnail, title, description, player address, duration, view count and publication date.

## 4. robots.txt
- Keep the current "allow all" rules for each crawler.
- Block /admin, /your-videos, /history, /subscriptions, /api/ (except the public thumbnail and channel image addresses Google needs), and the upload link (`/*?upload=`).
- Add `Sitemap: https://vodsters.com/sitemap.xml`.
- Those private pages also get "do not index" on the page itself.

## 5. Checking it works
- Load a watch page, a channel page and the sitemap directly, and confirm the tags are in the first HTML sent.
- Make sure the sitemap only lists public, ready videos (count compared with the database).
- Google's Rich Results Test only reads the live site, so this check runs after you publish: I'll test one watch page and report whether the video is detected. I can't run Google's tool myself, so I'll use Google's public structured-data test where it's reachable, or give you the exact link to paste in. After that, submit the sitemap in Google Search Console.

## Technical details
- `src/routes/watch.$id.tsx`: add `status`/`visibility` to the public select and loader data; `head()` adds a `scripts: [{ type: "application/ld+json", children }]` VideoObject (`embedUrl` = Cloudflare Stream iframe URL `https://[customer_subdomain]/[cloudflare_uid]/iframe`, `interactionStatistic` WatchAction count, `uploadDate` ISO with timezone, `duration` from `duration_seconds`), plus `robots: noindex` when not ready/Public.
- The sitemap's `video:player_loc` uses the same Cloudflare Stream iframe URL; one shared helper builds it for both.
- `src/routes/channel.$name.tsx`: `head({ loaderData })` uses profile display name/bio, adds canonical link, og:url and noindex when the profile is missing.
- New `src/routes/sitemap[.]xml.ts` server route using the public (read-only) client: reads public ready podcasts in pages of 1000 and channel handles, escapes XML, uses the `xmlns:video` namespace, `Cache-Control: public, max-age=3600`, returns an error instead of a partial file if a query fails.
- `noindex` meta on admin, your-videos, history and subscriptions routes.
- `public/robots.txt` edited in place.
