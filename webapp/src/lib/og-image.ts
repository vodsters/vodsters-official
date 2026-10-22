/**
 * Builds the share-preview ("Open Graph") copy of a cover image.
 *
 * Social platforms only render the large link-preview card when the image is
 * at least ~1200px wide, and several apps drop images over a few megabytes.
 * Creators upload covers of any size, so we derive a fixed 1200x630 JPEG:
 * scale to cover, centre-crop, no letterbox bars.
 *
 * Browser-only (uses canvas). Returns null when the browser can't do it —
 * callers then fall back to the original cover rather than blocking a save.
 */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** Same storage folder as the cover, with an `-og.jpg` suffix. */
export function ogPathFor(thumbnailPath: string): string {
  return `${thumbnailPath.replace(/\.[^./]+$/, "")}-og.jpg`;
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file);
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("decode failed"));
      img.src = url;
    });
  } finally {
    // Revoked after decode: the bitmap data is already in memory.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export async function buildOgImage(file: File): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  try {
    const source = await loadBitmap(file);
    const sw = "width" in source ? source.width : 0;
    const sh = "height" in source ? source.height : 0;
    if (!sw || !sh) return null;

    const canvas = document.createElement("canvas");
    canvas.width = OG_WIDTH;
    canvas.height = OG_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Cover + centre-crop.
    const scale = Math.max(OG_WIDTH / sw, OG_HEIGHT / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source as CanvasImageSource, (OG_WIDTH - dw) / 2, (OG_HEIGHT - dh) / 2, dw, dh);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), "image/jpeg", 0.85),
    );
    if ("close" in source && typeof source.close === "function") source.close();
    return blob;
  } catch {
    return null;
  }
}
