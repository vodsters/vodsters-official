import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const createSchema = z.object({
  r2OriginalKey: z.string().min(1).max(600),
  sourceSizeBytes: z.number().int().positive().max(30 * 1024 * 1024 * 1024),
  durationSeconds: z.number().positive().max(24 * 60 * 60).nullable().optional(),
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

    const { verifyR2OriginalObject } = await import("./r2-upload.server");
    await verifyR2OriginalObject({
      userId: context.userId,
      objectKey: data.r2OriginalKey,
      expectedSize: data.sourceSizeBytes,
    });

    const { data: row, error } = await context.supabase
      .from("podcasts")
      .insert({
        user_id: context.userId,
        title: data.title,
        description: data.description ?? null,
        category: data.category,
        visibility: data.visibility,
        r2_original_key: data.r2OriginalKey,
        r2_media_prefix: `${data.r2OriginalKey.slice(0, data.r2OriginalKey.lastIndexOf("/") + 1)}hls/`,
        source_size_bytes: data.sourceSizeBytes,
        duration_seconds: data.durationSeconds ?? null,
        thumbnail_url: data.thumbnailPath
          ? `/api/public/thumbnails/${data.thumbnailPath}`
          : null,
        og_image_url: data.ogImagePath ? `/api/public/thumbnails/${data.ogImagePath}` : null,
        status: "processing",
        channel_name: data.channelName ?? null,
        channel_avatar: data.channelAvatar ?? null,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);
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
    const { publicR2Url } = await import("./r2-public.server");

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
    return rows.map((row) => ({
      ...row,
      thumbnail_url: row.thumbnail_url ?? publicR2Url(row.r2_thumbnail_key),
      comment_count: counts.get(row.id) ?? 0,
    }));
  });

export const deleteMyPodcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error: lookupError } = await context.supabase
      .from("podcasts")
      .select("r2_original_key, r2_playback_key, r2_media_prefix, r2_thumbnail_key, thumbnail_url, og_image_url")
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
    // podcast references.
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

    if (row?.r2_original_key || row?.r2_playback_key || row?.r2_thumbnail_key || row?.r2_media_prefix) {
      const { deleteR2Object, deleteR2Prefix } = await import("./r2-upload.server");
      const objects = [
        row.r2_original_key ? { objectKey: row.r2_original_key, bucket: "originals" as const } : null,
        row.r2_playback_key && !row.r2_media_prefix ? { objectKey: row.r2_playback_key, bucket: "media" as const } : null,
        row.r2_thumbnail_key && !row.r2_media_prefix ? { objectKey: row.r2_thumbnail_key, bucket: "media" as const } : null,
      ].filter((object): object is { objectKey: string; bucket: "originals" | "media" } => object !== null);
      await Promise.all(objects.map((object) => deleteR2Object({ ...object, userId: context.userId })));
      if (row.r2_media_prefix) await deleteR2Prefix({ userId: context.userId, prefix: row.r2_media_prefix });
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
    // after the database points at the new files.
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
  "id, user_id, title, description, category, r2_playback_key, r2_thumbnail_key, thumbnail_url, og_image_url, duration_seconds, views, channel_name, channel_avatar, created_at, status, visibility";

export const getPublicPodcast = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();

    let { data: row } = await client
      .from("podcasts")
      .select(publicSelect)
      .eq("id", data.id)
      .maybeSingle();

    // Source keys stay server-side. Read one only for a listed video still
    // waiting for its HLS playback key.
    let originalKey: string | null = null;
    if (!row || (row.status === "processing" && !row.r2_playback_key)) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: pending } = await supabaseAdmin
        .from("podcasts")
        .select(`${publicSelect}, r2_original_key`)
        .eq("id", data.id)
        .eq("status", "processing")
        .in("visibility", ["Public", "Unlisted"])
        .maybeSingle();
      if (pending) {
        const { r2_original_key: fetchedOriginalKey, ...publicFields } = pending;
        originalKey = fetchedOriginalKey;
        if (!row) {
          row = publicFields;
        }
      }
    }

    if (!row) return null;
    const { attachHandles } = await import("./channel-handles.server");
    const { publicR2Url } = await import("./r2-public.server");
    const [withHandle] = await attachHandles(client, [row]);
    if (!withHandle) return null;
    let r2OriginalPlaybackUrl: string | null = null;
    if (!withHandle.r2_playback_key && originalKey) {
      const { signR2OriginalPlaybackUrl } = await import("./r2-upload.server");
      r2OriginalPlaybackUrl = await signR2OriginalPlaybackUrl(originalKey);
    }
    return {
      ...withHandle,
      r2PlaybackUrl: publicR2Url(withHandle.r2_playback_key),
      r2OriginalPlaybackUrl,
      thumbnail_url: withHandle.thumbnail_url ?? publicR2Url(withHandle.r2_thumbnail_key),
    };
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
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(60);

  if (error) throw new Error(error.message);
  const { attachHandles } = await import("./channel-handles.server");
  const { publicR2Url } = await import("./r2-public.server");
  return (await attachHandles(client, data ?? [])).map((row) => ({
    ...row,
    thumbnail_url: row.thumbnail_url ?? publicR2Url(row.r2_thumbnail_key),
  }));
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
      .eq("category", data.category)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(60);

    if (error) throw new Error(error.message);
    const { attachHandles } = await import("./channel-handles.server");
    const { publicR2Url } = await import("./r2-public.server");
    return (await attachHandles(client, rows ?? [])).map((row) => ({
      ...row,
      thumbnail_url: row.thumbnail_url ?? publicR2Url(row.r2_thumbnail_key),
    }));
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
      .eq("user_id", data.creatorId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    const { attachHandles } = await import("./channel-handles.server");
    const { publicR2Url } = await import("./r2-public.server");
    return (await attachHandles(client, rows ?? [])).map((row) => ({
      ...row,
      thumbnail_url: row.thumbnail_url ?? publicR2Url(row.r2_thumbnail_key),
    }));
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
    const { publicR2Url } = await import("./r2-public.server");
    const withHandles = (await attachHandles(client, rows ?? [])).map((row) => ({
      ...row,
      thumbnail_url: row.thumbnail_url ?? publicR2Url(row.r2_thumbnail_key),
    }));
    const byId = new Map(withHandles.map((r) => [r.id, r]));
    const items = pageIds.flatMap((id) => {
      const r = byId.get(id);
      return r ? [r] : [];
    });
    return { items, seed, nextOffset };
  });
