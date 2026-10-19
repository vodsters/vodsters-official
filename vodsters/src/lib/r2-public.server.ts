/** Builds public delivery URLs for objects in the R2 media bucket. */
export function publicR2Url(key: string | null): string | null {
  const base = process.env["R2_PUBLIC_BASE_URL"]?.replace(/\/+$/, "");
  if (!base || !key) return null;
  try {
    const parsed = new URL(base);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;
  } catch {
    return null;
  }
}
