import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const podcastSchema = z.object({ podcastId: z.string().uuid() });

export const recordView = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => podcastSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("podcast_views")
      .insert({ podcast_id: data.podcastId, user_id: context.userId });

    // 23505 = unique violation: this user already viewed this podcast.
    // The view count stays as-is, but history moves the podcast to the top.
    if (error && error.code !== "23505") throw new Error(error.message);

    if (error) {
      await context.supabase
        .from("podcast_views")
        .update({ last_watched_at: new Date().toISOString() })
        .eq("podcast_id", data.podcastId)
        .eq("user_id", context.userId);
    }

    return { ok: true };
  });

const anonSchema = z.object({
  podcastId: z.string().uuid(),
  visitorId: z.string().min(8).max(64),
});

/** Public: records one view per anonymous visitor per podcast. */
export const recordAnonView = createServerFn({ method: "POST" })
  .inputValidator((input) => anonSchema.parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const supabase = createPublicClient();

    const { error } = await supabase
      .from("podcast_views")
      .insert({ podcast_id: data.podcastId, visitor_id: data.visitorId });

    // 23505 = unique violation: this visitor already viewed this podcast.
    if (error && error.code !== "23505") throw new Error(error.message);

    return { ok: true };
  });

export const listMyHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ offset: z.number().int().min(0).max(100000).default(0) }).parse(input ?? {}),
  )
  .handler(async ({ context, data }) => {
    const { data: views, error } = await context.supabase
      .from("podcast_views")
      .select("podcast_id, last_watched_at")
      .eq("user_id", context.userId)
      .order("last_watched_at", { ascending: false })
      .order("id", { ascending: false })
      .range(data.offset, data.offset + 23);

    if (error) throw new Error(error.message);
    const ids = (views ?? []).map((v) => v.podcast_id);
    // Page-full is judged on view rows, not joined podcasts (some may be deleted/private).
    const nextOffset = ids.length === 24 ? data.offset + 24 : null;
    if (ids.length === 0) return { items: [], nextOffset };

    const { data: rows, error: podcastError } = await context.supabase
      .from("podcasts")
      .select(
        "id, user_id, title, thumbnail_url, duration_seconds, views, channel_name, channel_avatar, created_at",
      )
      .in("id", ids);

    if (podcastError) throw new Error(podcastError.message);

    const { attachHandles } = await import("./channel-handles.server");
    const withHandles = await attachHandles(context.supabase, rows ?? []);
    const byId = new Map(withHandles.map((row) => [row.id, row]));

    const items = ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [row] : [];
    });
    return { items, nextOffset };
  });
