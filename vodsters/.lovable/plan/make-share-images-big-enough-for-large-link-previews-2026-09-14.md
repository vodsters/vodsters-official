# Make share images big enough for large link previews

## What I found

There is **no resizing anywhere** — whatever image the creator picks in the upload dialog is stored exactly as chosen, and that same file is used both as the on-page cover and as the share image.

Measured every cover image currently stored:

| Stored size | Bytes | Verdict for link previews |
|---|---|---|
| 1280x720 | 355 KB | fine |
| 1280x720 | 1.5 MB | works, heavier than needed |
| 320x180 | 11 KB | too small — forces the small card |
| 2044x1156 | 2.2 MB | too heavy for some apps |
| 2560x1920 | 4.0 MB | wrong shape (4:3) and too heavy |
| 1280x720 | 1.2 MB | works |
| 1290x720 | 247 KB | fine |
| Cloudflare auto-thumbnail | — | Cloudflare's default is a small width (~640px) — too small |

So the problem is real but uneven: one video has a 320px-wide image, one video uses Cloudflare's small auto-thumbnail, and two are multi-megabyte files that some apps refuse to render even though the pixels are large enough. Facebook falls back to the small card in exactly those cases.

`twitter:card` is confirmed set to `summary_large_image` on video pages (and the site default matches).

## The fix

**Generate a share-sized copy of the cover at upload time, in the browser.**

When a creator picks a cover, the browser also produces a 1200x630 JPEG version: the image is scaled up or down to cover that frame, centre-cropped, and small images are upscaled so the width requirement is always met. Both files are stored — the original for the page, the 1200x630 copy purely for share previews. Video pages then point the share tags at that copy.

For videos with no custom cover (using Cloudflare's automatic frame), the share tag asks Cloudflare for a 1200x675 rendition instead of the small default, by adding sizing parameters to the image link.

The eight existing videos get their share copy created once, as a one-off pass, so old links improve too.

**Both flows are covered, explicitly:** the share copy is produced whenever a creator picks a cover image — in the upload dialog on first publish, and in the video detail editing dialog when the cover is changed after publishing. Changing a cover later replaces both the page image and the share copy together, so they never drift apart.

### Why in the browser and not on the server

Our server runtime can't run normal image-processing libraries, so resizing there would mean pulling in a heavy WebAssembly image codec — more risk and slower page loads for no visual gain. The browser already has everything needed, it happens once per upload, and it also solves the file-size problem: the 1200x630 copy is a compressed JPEG a few hundred KB in size instead of a 4 MB PNG.

Trade-off: it runs on the creator's device, so a very old phone browser could theoretically fail. If it does, we fall back to the current behaviour (original image as share image) rather than blocking the upload.

### Alternative considered

Generating the share size on demand at request time keeps a single stored file, but needs image processing in a runtime that can't do it well, adds latency for crawlers, and risks a crawler timing out and showing no preview at all. Not recommended.

## Files touched

- `src/components/vodsters/UploadDialog.tsx` — produce and upload the 1200x630 copy alongside the chosen cover
- new `src/lib/og-image.ts` — the canvas resize/crop helper
- `src/lib/podcasts.functions.ts` — accept and store the share-image path (new column on the videos table)
- `src/routes/watch.$id.tsx` — point `og:image` / `twitter:image` at the share copy; add sizing parameters for Cloudflare-hosted thumbnails
- `src/components/vodsters/EditPodcastDialog.tsx` — same share copy when a cover is replaced
- one migration adding the share-image column, plus a one-off backfill for the existing eight videos

## Uncertain / worth flagging

- I could not verify Cloudflare's resized thumbnail from here (the request was blocked from this environment), so the exact rendition is unconfirmed. If sizing parameters don't work, that one video gets a generated share copy from its stored frame instead — I'd confirm during implementation.
- Confirmed decision: centre-crop to 1200x630 (no letterbox bars), so a 16:9 cover loses a little from the top and bottom.
- Previews only change on the live site after a publish, and Facebook/WhatsApp keep serving what they last fetched until re-scraped — that can be forced in Facebook's sharing debugger.
