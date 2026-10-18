# Announce new public videos on Discord

## What changes for people
- When a video is finished processing and public, the Discord channel automatically gets this message:
  ```text
  New video from [channel name]!
  https://vodsters.com/watch/[id]
  ```
  The link is on its own line, so Discord shows the preview card.
- Each video is posted only once. Editing the title or description, or switching it private and back to public, never posts it again.
- Private, deleted or still-processing videos are never posted. A video uploaded as private is posted the first time its owner makes it public, after it has finished processing.
- Videos already on the site are not posted, so the channel won't get flooded on day one.
- If Discord is down or the link is wrong, the error is noted in the server logs and the upload carries on normally.
- After you approve, a secure form opens so you can paste the webhook link as DISCORD_WEBHOOK_URL.

## Technical details
- Migration: add the nullable column `podcasts.discord_announced_at timestamptz`. Set it to `now()` for all rows that are already `status='ready' AND visibility='Public'`.
- New `src/lib/discord-announce.server.ts` with `announceIfEligible(podcastId)`:
  - It uses the admin client to claim the video in one step: `update podcasts set discord_announced_at=now() where id=? and status='ready' and visibility='Public' and discord_announced_at is null returning ...`. When no row comes back, it does nothing. This also stops two requests arriving at once from posting twice.
  - It reads the channel name (`channel_profiles.display_name`, falling back to the handle), then POSTs `{ content }` to `process.env.DISCORD_WEBHOOK_URL` with a 5-second timeout.
  - The whole thing is wrapped in try/catch with `console.error`. If the secret is missing, it logs and skips. A failed post is not retried, so a broken webhook can never cause duplicate posts.
- It is called after the update succeeds, in the three places in `src/lib/podcasts.functions.ts` where a video can become ready and public:
  - when a video is created and is already ready,
  - `refreshPodcastStatus` when it changes to ready,
  - `updateMyPodcast` when visibility is set to Public.
- Secret: `DISCORD_WEBHOOK_URL`, requested with the secure form.
- Test: post a test video to confirm one message arrives. Then edit it and toggle its visibility to confirm no second message is sent.

## Other places a video becomes ready
I checked the whole app. There is no Cloudflare webhook, and none of the background jobs (upload cleanup, ban expiry, the Didit webhook) or the admin tools mark a video ready or change its visibility. The only places are the three listed above, so those are the only places the Discord post is triggered.
