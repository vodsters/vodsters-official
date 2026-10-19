import { createFileRoute } from "@tanstack/react-router";
const BASE_URL = "https://vodsters.com";
const PAGE = 1000;

function esc(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function r2AssetUrl(key: string | null): string | null {
  const base = process.env["R2_PUBLIC_BASE_URL"]?.replace(/\/+$/, "");
  if (!key || !base) return null;
  return `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

function thumb(path: string | null, key: string | null): string | null {
  if (path?.startsWith("http")) return path;
  if (path) return `${BASE_URL}${path}`;
  return r2AssetUrl(key);
}

type Row = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  r2_playback_key: string | null;
  r2_thumbnail_key: string | null;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  views: number | null;
  created_at: string;
};

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const { createPublicClient } = await import("@/lib/public-client.server");
        const client = createPublicClient();

        const videos: Row[] = [];
        for (let from = 0; ; from += PAGE) {
          const { data, error } = await client
            .from("podcasts")
            .select(
              "id, user_id, title, description, r2_playback_key, r2_thumbnail_key, thumbnail_url, duration_seconds, views, created_at",
            )
            .eq("status", "ready")
            .eq("visibility", "Public")
            .order("created_at", { ascending: false })
            .range(from, from + PAGE - 1);
          if (error) return new Response("Sitemap unavailable", { status: 503 });
          videos.push(...((data ?? []) as Row[]));
          if (!data || data.length < PAGE) break;
        }

        const latestByUser = new Map<string, string>();
        for (const v of videos) if (!latestByUser.has(v.user_id)) latestByUser.set(v.user_id, v.created_at);

        const handles = new Map<string, string>();
        const ids = [...latestByUser.keys()];
        for (let i = 0; i < ids.length; i += 200) {
          const { data, error } = await client
            .from("channel_profiles")
            .select("user_id, handle")
            .in("user_id", ids.slice(i, i + 200));
          if (error) return new Response("Sitemap unavailable", { status: 503 });
          for (const r of data ?? []) handles.set(r.user_id as string, r.handle as string);
        }

        const parts: string[] = [];
        parts.push(
          `<url><loc>${BASE_URL}/</loc>${videos[0] ? `<lastmod>${new Date(videos[0].created_at).toISOString()}</lastmod>` : ""}</url>`,
        );
        for (const [userId, last] of latestByUser) {
          const h = handles.get(userId);
          if (!h) continue;
          parts.push(
            `<url><loc>${BASE_URL}/channel/${esc(encodeURIComponent(h))}</loc><lastmod>${new Date(last).toISOString()}</lastmod></url>`,
          );
        }
        for (const v of videos) {
          const desc = (v.description?.replace(/\s+/g, " ").trim() || v.title).slice(0, 2000);
          const date = new Date(v.created_at).toISOString();
          parts.push(
            `<url><loc>${BASE_URL}/watch/${v.id}</loc><lastmod>${date}</lastmod><video:video>` +
              (thumb(v.thumbnail_url, v.r2_thumbnail_key)
                ? `<video:thumbnail_loc>${esc(thumb(v.thumbnail_url, v.r2_thumbnail_key)!)}</video:thumbnail_loc>`
                : "") +
              `<video:title>${esc(v.title.slice(0, 100))}</video:title>` +
              `<video:description>${esc(desc)}</video:description>` +
              (r2AssetUrl(v.r2_playback_key)
                ? `<video:content_loc>${esc(r2AssetUrl(v.r2_playback_key)!)}</video:content_loc>`
                : "") +
              (v.duration_seconds && v.duration_seconds > 0
                ? `<video:duration>${Math.min(28800, Math.round(v.duration_seconds))}</video:duration>`
                : "") +
              `<video:view_count>${v.views ?? 0}</video:view_count>` +
              `<video:publication_date>${date}</video:publication_date>` +
              `<video:family_friendly>yes</video:family_friendly>` +
              `</video:video></url>`,
          );
        }

        const xml =
          `<?xml version="1.0" encoding="UTF-8"?>\n` +
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n` +
          parts.join("\n") +
          `\n</urlset>\n`;
        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
