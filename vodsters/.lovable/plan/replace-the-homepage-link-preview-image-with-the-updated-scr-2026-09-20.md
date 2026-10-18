# Replace the homepage link-preview image with the updated screenshot

## What I found (answers to your questions)

**1. Where the homepage og:image is set — it isn't.** The homepage (`src/routes/index.tsx`) sets a title, description, og:title and og:description but **no og:image or twitter:image at all**. The root layout sets `twitter:card: summary_large_image` but also no image. I confirmed against the live site: `https://vodsters.com/` currently serves no og:image tag. The "old screenshot" you see in link previews is the hosting platform's automatic preview screenshot, which it generates and caches itself — that's why it's out of date and why no code points at it.

**2. Dimensions of the current image.** None is stored in the project — the automatic preview is platform-managed, so there's no file to measure or replace.

**3. Is the same image used anywhere else?** No. Watch pages use their own per-video share copies (the 1200x630 system) or Cloudflare-sized thumbnails; the favicon, PWA icons and apple-touch-icon are separate files in `public/`. Nothing shares a homepage preview image.

**4. How a new image gets in.** You already handed it to me — `screenshot-platform-preview.png` from this chat. It is exactly **1200x630**, the ideal share size, so no cropping or resizing is needed. Only step: compress it (currently 669 KB as PNG; I'll save it as a JPEG around 150–300 KB so WhatsApp and other apps don't drop it).

**5. Does code need to change?** Yes. Since no og:image exists today, "swapping a file" alone would change nothing — the code has to start pointing at the image. That's part of this plan.

**6. Same system as the watch pages?** No, separate. Watch pages generate a per-video 1200x630 share copy at upload time and point og:image at it (with Cloudflare sizing parameters for videos without a custom cover). The homepage gets one static image file, referenced directly.

## Change

1. Compress `screenshot-platform-preview.png` to a JPEG (quality ~85) and upload it as a CDN asset (`src/assets/home-share.jpg`), so it's served from Lovable's asset infrastructure with a stable URL.
2. In `src/routes/index.tsx`, add to `head()`:
   - `{ property: "og:image", content: "https://vodsters.com" + asset.url }`
   - `{ name: "twitter:image", content: "https://vodsters.com" + asset.url }`

   (Absolute URL built the same way the watch page builds its share-image URLs; the asset URL itself is site-relative.)

Nothing else changes — no other pages, no watch-page logic, no icons.

## Verification

- Type-check clean.
- Rendered homepage head shows og:image and twitter:image at the absolute URL; image loads and is 1200x630.
- Live site keeps the old automatic preview until the next **publish**; after publishing, Facebook/WhatsApp may still serve what they last fetched until re-scraped (forceable via Facebook's Sharing Debugger).

## Files touched

- `src/assets/home-share.jpg` + `.asset.json` (new — the compressed screenshot)
- `src/routes/index.tsx` (two meta entries)
