import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const createSchema = z.object({
  cloudflareUid: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional().nullable(),
  category: z.string().min(1).max(60),
  visibility: z.enum(["Public", "Unlisted", "Private"]).default("Public"),
  thumbnailPath: z.string().max(400).optional().nullable(),
  ogImagePath: z.string().max(400).optional().nullable(),
  channelName: z.string().max(120).optional().nullable(),
  channelAvatar: z.string().max(600).optional().nullable(),
});

function ownedThumbnailPath(url: string | null, userId: string): string | null {
  const prefix = "/api/public/thumbnails/";
  if (!url?.startsWith(prefix)) return null;
  const path = url.slice(prefix.length);
  if (!path || path.includes("..") || !path.startsWith(`${userId}/`)) return null;
  return path;
}

export const createPodcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => createSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Server-side verification gate, mirroring the upload-slot check: saving a
    // video is blocked for anyone who is not approved or exempt.
    const { assertUploadAllowed } = await import("./verification.server");
    await assertUploadAllowed(context.userId);

    const { getVideoDetails, deleteVideo, ensurePublicPlayback } =
      await import("./cloudflare-stream.server");

    const { MIN_DURATION_SECONDS, MIN_DURATION_MESSAGE, isOwnerEmail } =
      await import("./upload-rules");

    // Exemption is based on the authenticated session's verified email claim,
    // never on client-supplied data.
    const claims = context.claims as { email?: string };
    const exempt = isOwnerEmail(claims.email);

    let details = await getVideoDetails(data.cloudflareUid);
    // Cloudflare only reports a real duration once encoding is done; before that
    // it can report a placeholder (e.g. -1). Wait for a final, trustworthy value.
    const finalDuration = () =>
      details.ready &&
      typeof details.durationSeconds === "number" &&
      details.durationSeconds > 0
        ? details.durationSeconds
        : null;

    for (let attempt = 0; attempt < 5 && finalDuration() === null; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      details = await getVideoDetails(data.cloudflareUid);
    }

    const duration = finalDuration();
    // Never delete on a provisional length: only a final duration can fail the
    // minimum-length rule. Unknown yet => keep the video and save it as processing.
    if (!exempt && duration !== null && duration < MIN_DURATION_SECONDS) {
      await deleteVideo(data.cloudflareUid);
      throw new Error(MIN_DURATION_MESSAGE);
    }

    // A signed-URL flag would make the player return 401 for every viewer.
    if (details.requireSignedURLs) await ensurePublicPlayback(data.cloudflareUid);

    const { data: row, error } = await context.supabase
      .from("podcasts")
      .insert({
        user_id: context.userId,
        title: data.title,
        description: data.description ?? null,
        category: data.category,
        visibility: data.visibility,
        cloudflare_uid: data.cloudflareUid,
        customer_subdomain: details.subdomain,
        duration_seconds: duration,
        thumbnail_url: data.thumbnailPath
          ? `/api/public/thumbnails/${data.thumbnailPath}`
          : details.thumbnail,
        og_image_url: data.ogImagePath ? `/api/public/thumbnails/${data.ogImagePath}` : null,
        status: details.ready ? "ready" : "processing",
        channel_name: data.channelName ?? null,
        channel_avatar: data.channelAvatar ?? null,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);
    const { announceIfEligible } = await import("./discord-announce.server");
    await announceIfEligible(row.id);
    return { id: row.id };
  });

export const listMyPodcasts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("podcasts")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const rows = data ?? [];
    if (rows.length === 0) return rows.map((row) => ({ ...row, comment_count: 0 }));

    // Owners can't read comments on their private/processing podcasts under RLS,
    // so count with the admin client scoped strictly to their own podcast ids.
    const ids = rows.map((row) => row.id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: comments } = await supabaseAdmin
      .from("podcast_comments")
      .select("podcast_id")
      .in("podcast_id", ids);

    const counts = new Map<string, number>();
    for (const c of comments ?? []) {
      counts.set(c.podcast_id, (counts.get(c.podcast_id) ?? 0) + 1);
    }
    return rows.map((row) => ({ ...row, comment_count: counts.get(row.id) ?? 0 }));
  });

export const refreshPodcastStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("podcasts")
      .select("id, cloudflare_uid, status, thumbnail_url")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    if (row.status === "ready") return { status: "ready" as const };

    const { getVideoDetails, VideoNotFoundError } = await import("./cloudflare-stream.server");

    let details;
    try {
      details = await getVideoDetails(row.cloudflare_uid);
    } catch (error) {
      // The video is gone from the host (deleted or an abandoned upload swept).
      // Mark it failed so the page stops polling and can tell the creator.
      if (error instanceof VideoNotFoundError) {
        await context.supabase.from("podcasts").update({ status: "error" }).eq("id", row.id);
        return { status: "error" as const };
      }
      throw error;
    }

    if (!details.ready) return { status: "processing" as const };

    await context.supabase
      .from("podcasts")
      .update({
        status: "ready",
        duration_seconds: details.durationSeconds,
        customer_subdomain: details.subdomain,
        thumbnail_url: row.thumbnail_url ?? details.thumbnail,
      })
      .eq("id", row.id);

    const { announceIfEligible } = await import("./discord-announce.server");
    await announceIfEligible(row.id);
    return { status: "ready" as const };
  });

export const deleteMyPodcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error: lookupError } = await context.supabase
      .from("podcasts")
      .select("cloudflare_uid, thumbnail_url, og_image_url")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (lookupError) throw new Error(lookupError.message);

    const { error } = await context.supabase
      .from("podcasts")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);

    // Remove only files in this user's thumbnails folder that no remaining
    // podcast references. Older rows can point at Cloudflare's hosted image.
    if (row) {
      const candidates = [
        ownedThumbnailPath(row.thumbnail_url, context.userId),
        ownedThumbnailPath(row.og_image_url, context.userId),
      ].filter((path): path is string => path !== null);

      if (candidates.length > 0) {
        const { data: remaining, error: remainingError } = await context.supabase
          .from("podcasts")
          .select("thumbnail_url, og_image_url")
          .eq("user_id", context.userId);

        if (remainingError) {
          console.error("[storage cleanup] Could not check remaining thumbnail references", remainingError.message);
        } else {
          const referenced = new Set(
            (remaining ?? []).flatMap((podcast) => [
              ownedThumbnailPath(podcast.thumbnail_url, context.userId),
              ownedThumbnailPath(podcast.og_image_url, context.userId),
            ]).filter((path): path is string => path !== null),
          );
          const unused = [...new Set(candidates)].filter((path) => !referenced.has(path));

          if (unused.length > 0) {
            const { error: cleanupError } = await context.supabase.storage
              .from("thumbnails")
              .remove(unused);
            if (cleanupError) {
              console.error("[storage cleanup] Could not remove podcast thumbnails", cleanupError.message);
            }
          }
        }
      }
    }

    if (row?.cloudflare_uid) {
      const { deleteVideo } = await import("./cloudflare-stream.server");
      await deleteVideo(row.cloudflare_uid);
    }
    return { ok: true };
  });

const updateSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(5000).nullable().optional(),
  category: z.string().min(1).max(60).optional(),
  visibility: z.enum(["Public", "Private"]).optional(),
  thumbnailPath: z.string().max(400).nullable().optional(),
  ogImagePath: z.string().max(400).nullable().optional(),
});

export const updateMyPodcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => updateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const patch: Record<string, string | null> = { updated_at: new Date().toISOString() };
    if (data.title !== undefined) patch["title"] = data.title;
    if (data.description !== undefined) patch["description"] = data.description;
    if (data.category !== undefined) patch["category"] = data.category;
    if (data.visibility !== undefined) patch["visibility"] = data.visibility;
    if (data.thumbnailPath) {
      patch["thumbnail_url"] = `/api/public/thumbnails/${data.thumbnailPath}`;
      // A replaced cover must replace its share copy too, so the two never drift.
      patch["og_image_url"] = data.ogImagePath
        ? `/api/public/thumbnails/${data.ogImagePath}`
        : null;
    }

    // Keep the previous cover URLs so replaced uploaded files can be removed
    // after the database points at the new files. Cloudflare generated
    // thumbnails are ignored by ownedThumbnailPath.
    let previous: { thumbnail_url: string | null; og_image_url: string | null } | null = null;
    if (data.thumbnailPath) {
      const { data: current, error: lookupError } = await context.supabase
        .from("podcasts")
        .select("thumbnail_url, og_image_url")
        .eq("id", data.id)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (lookupError) throw new Error(lookupError.message);
      if (!current) throw new Error("Video not found.");
      previous = current;
    }

    const { error } = await context.supabase
      .from("podcasts")
      .update(patch as never)
      .eq("id", data.id)
      .eq("user_id", context.userId);

    if (error) throw new Error(error.message);

    if (previous) {
      const candidates = [
        ownedThumbnailPath(previous.thumbnail_url, context.userId),
        ownedThumbnailPath(previous.og_image_url, context.userId),
      ].filter((path): path is string => path !== null);

      if (candidates.length > 0) {
        const { data: remaining, error: remainingError } = await context.supabase
          .from("podcasts")
          .select("thumbnail_url, og_image_url")
          .eq("user_id", context.userId);

        if (remainingError) {
          console.error("[storage cleanup] Could not check remaining thumbnail references", remainingError.message);
        } else {
          const referenced = new Set(
            (remaining ?? []).flatMap((podcast) => [
              ownedThumbnailPath(podcast.thumbnail_url, context.userId),
              ownedThumbnailPath(podcast.og_image_url, context.userId),
            ]).filter((path): path is string => path !== null),
          );
          const unused = [...new Set(candidates)].filter((path) => !referenced.has(path));

          if (unused.length > 0) {
            const { error: cleanupError } = await context.supabase.storage
              .from("thumbnails")
              .remove(unused);
            if (cleanupError) {
              console.error("[storage cleanup] Could not remove replaced podcast thumbnails", cleanupError.message);
            }
          }
        }
      }
    }

    if (data.visibility === "Public") {
      const { announceIfEligible } = await import("./discord-announce.server");
      await announceIfEligible(data.id);
    }
    return { ok: true };
  });

const publicSelect =
  "id, user_id, title, description, category, cloudflare_uid, customer_subdomain, thumbnail_url, og_image_url, duration_seconds, views, channel_name, channel_avatar, created_at, status, visibility";

export const getPublicPodcast = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();

    const { data: row } = await client
      .from("podcasts")
      .select(publicSelect)
      .eq("id", data.id)
      .maybeSingle();

    if (!row) return null;
    const { attachHandles } = await import("./channel-handles.server");
    const [withHandle] = await attachHandles(client, [row]);
    return withHandle ?? null;
  });

// NOTE: returns a deterministic newest-first order. Feeds that want a random
// order shuffle client-side after hydration (see src/routes/index.tsx) so
// SSR HTML and the first client render always match.
export const listPublicPodcasts = createServerFn({ method: "GET" }).handler(async () => {
  const { createPublicClient } = await import("./public-client.server");
  const client = createPublicClient();

  const { data, error } = await client
    .from("podcasts")
    .select(publicSelect)
    .eq("visibility", "Public")
    .eq("status", "ready")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(60);

  if (error) throw new Error(error.message);
  const { attachHandles } = await import("./channel-handles.server");
  return attachHandles(client, data ?? []);
});

export const listPublicPodcastsByCategory = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ category: z.string().min(1).max(60) }).parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();

    const { data: rows, error } = await client
      .from("podcasts")
      .select(publicSelect)
      .eq("visibility", "Public")
      .eq("status", "ready")
      .eq("category", data.category)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(60);

    if (error) throw new Error(error.message);
    const { attachHandles } = await import("./channel-handles.server");
    return attachHandles(client, rows ?? []);
  });

export const listCreatorPodcasts = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ creatorId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();

    const { data: rows, error } = await client
      .from("podcasts")
      .select(publicSelect)
      .eq("visibility", "Public")
      .eq("status", "ready")
      .eq("user_id", data.creatorId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    const { attachHandles } = await import("./channel-handles.server");
    return attachHandles(client, rows ?? []);
  });

export const FEED_PAGE_SIZE = 24;

function seededRank(id: string, seed: string): number {
  // FNV-1a hash of id+seed: a stable pseudo-random position for this visit.
  let h = 0x811c9dc5;
  const s = id + seed;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Home feed in a random order fixed by `seed`, one page at a time. The same
 * seed always yields the same order, so later pages never repeat or skip.
 */
export const listHomeFeed = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z
      .object({
        category: z.string().min(1).max(60).optional(),
        excludeId: z.string().uuid().optional(),
        seed: z.string().min(1).max(40).optional(),
        offset: z.number().int().min(0).max(100000).default(0),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();
    const seed = data.seed ?? Math.random().toString(36).slice(2, 12);

    let idQuery = client
      .from("podcasts")
      .select("id")
      .eq("visibility", "Public")
      .eq("status", "ready");
    if (data.category) idQuery = idQuery.eq("category", data.category);
    if (data.excludeId) idQuery = idQuery.neq("id", data.excludeId);
    // Signed-in viewers never see their own videos here. Identity comes only
    // from the validated bearer token; a missing/invalid token means no filter.
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const auth = getRequestHeader("authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (token) {
      const { data: who } = await client.auth.getUser(token);
      if (who.user) idQuery = idQuery.neq("user_id", who.user.id);
    }
    const { data: idRows, error } = await idQuery.limit(10000);
    if (error) throw new Error(error.message);

    const ordered = (idRows ?? [])
      .map((r) => r.id)
      .sort((a, b) => seededRank(a, seed) - seededRank(b, seed) || (a < b ? -1 : 1));
    const pageIds = ordered.slice(data.offset, data.offset + FEED_PAGE_SIZE);
    const nextOffset =
      data.offset + FEED_PAGE_SIZE < ordered.length ? data.offset + FEED_PAGE_SIZE : null;
    if (pageIds.length === 0) return { items: [], seed, nextOffset: null };

    const { data: rows, error: rowsError } = await client
      .from("podcasts")
      .select(publicSelect)
      .in("id", pageIds);
    if (rowsError) throw new Error(rowsError.message);

    const { attachHandles } = await import("./channel-handles.server");
    const withHandles = await attachHandles(client, rows ?? []);
    const byId = new Map(withHandles.map((r) => [r.id, r]));
    const items = pageIds.flatMap((id) => {
      const r = byId.get(id);
      return r ? [r] : [];
    });
    return { items, seed, nextOffset };
  });
