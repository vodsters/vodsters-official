import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const channelSchema = z.object({ channel: z.string().min(1).max(120) });
const creatorSchema = z.object({ creatorId: z.string().uuid() });

export const getChannelOwner = createServerFn({ method: "GET" })
  .inputValidator((input) => channelSchema.parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();

    const { data: row, error } = await client
      .from("podcasts")
      .select("user_id, channel_name, channel_avatar")
      .eq("visibility", "Public")
      .eq("status", "ready")
      .eq("channel_name", data.channel)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!row) return null;
    return {
      creatorId: row.user_id,
      channelName: row.channel_name ?? data.channel,
      channelAvatar: row.channel_avatar ?? null,
    };
  });

export const getSubscriberCount = createServerFn({ method: "GET" })
  .inputValidator((input) => creatorSchema.parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();

    const { data: row, error } = await client
      .from("subscriber_counts")
      .select("count")
      .eq("creator_id", data.creatorId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return { count: row?.count ?? 0 };
  });


export const getSubscriptionState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => creatorSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("subscriptions")
      .select("id, notify")
      .eq("subscriber_id", context.userId)
      .eq("creator_id", data.creatorId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return {
      subscribed: Boolean(row),
      notify: ((row as { notify?: string } | null)?.notify === "none" ? "none" : "all") as "all" | "none",
    };
  });

export const setSubscriptionNotify = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ creatorId: z.string().uuid(), notify: z.enum(["all", "none"]) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("subscriptions")
      .update({ notify: data.notify })
      .eq("subscriber_id", context.userId)
      .eq("creator_id", data.creatorId);
    if (error) throw new Error(error.message);
    return { notify: data.notify };
  });

const toggleSchema = z.object({
  creatorId: z.string().uuid(),
  channelName: z.string().min(1).max(120),
  channelAvatar: z.string().max(600).optional().nullable(),
});

export const toggleSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => toggleSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (data.creatorId === context.userId) {
      throw new Error("You cannot subscribe to your own channel");
    }

    const { data: existing, error: lookupError } = await context.supabase
      .from("subscriptions")
      .select("id")
      .eq("subscriber_id", context.userId)
      .eq("creator_id", data.creatorId)
      .maybeSingle();

    if (lookupError) throw new Error(lookupError.message);

    if (existing) {
      const { error } = await context.supabase
        .from("subscriptions")
        .delete()
        .eq("id", existing.id)
        .eq("subscriber_id", context.userId);
      if (error) throw new Error(error.message);
      return { subscribed: false };
    }

    const { error } = await context.supabase.from("subscriptions").insert({
      subscriber_id: context.userId,
      creator_id: data.creatorId,
      channel_name: data.channelName,
      channel_avatar: data.channelAvatar ?? null,
    });
    if (error) throw new Error(error.message);
    return { subscribed: true };
  });

const feedSelect =
  "id, user_id, title, description, category, r2_playback_key, r2_thumbnail_key, thumbnail_url, og_image_url, duration_seconds, views, channel_name, channel_avatar, created_at";

export const listSubscriptionFeed = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ offset: z.number().int().min(0).max(100000).default(0) }).parse(input ?? {}),
  )
  .handler(async ({ context, data }) => {
    const { data: subs, error } = await context.supabase
      .from("subscriptions")
      .select("creator_id")
      .eq("subscriber_id", context.userId);

    if (error) throw new Error(error.message);
    const creatorIds = [...new Set((subs ?? []).map((s) => s.creator_id))];
    if (creatorIds.length === 0) return [];

    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();

    const { data: rows, error: feedError } = await client
      .from("podcasts")
      .select(feedSelect)
      .eq("visibility", "Public")
      .eq("status", "ready")
      .in("user_id", creatorIds)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(data.offset, data.offset + 23);

    if (feedError) throw new Error(feedError.message);

    const { attachHandles } = await import("./channel-handles.server");
    const { publicR2Url } = await import("./r2-public.server");
    return (await attachHandles(client, rows ?? [])).map((row) => ({
      ...row,
      thumbnail_url: row.thumbnail_url ?? publicR2Url(row.r2_thumbnail_key),
    }));
  });

export const listMySubscriptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: subs, error } = await context.supabase
      .from("subscriptions")
      .select("creator_id, channel_name, channel_avatar, created_at")
      .eq("subscriber_id", context.userId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    if (!subs || subs.length === 0) return [];

    const creatorIds = subs.map((s) => s.creator_id);

    // Freshest display name/avatar from each creator's public podcasts.
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();
    const { data: podcasts } = await client
      .from("podcasts")
      .select("user_id, channel_name, channel_avatar, created_at")
      .eq("visibility", "Public")
      .eq("status", "ready")
      .in("user_id", creatorIds)
      .order("created_at", { ascending: false });

    const { handlesFor } = await import("./channel-handles.server");
    const handles = await handlesFor(client, creatorIds);

    const latest = new Map<
      string,
      { name: string | null; avatar: string | null; uploadAt: string | null }
    >();
    for (const p of podcasts ?? []) {
      if (!latest.has(p.user_id)) {
        latest.set(p.user_id, {
          name: p.channel_name,
          avatar: p.channel_avatar,
          uploadAt: p.created_at,
        });
      }
    }

    const result = subs.map((s) => {
      const fresh = latest.get(s.creator_id);
      const profile = handles.get(s.creator_id);
      return {
        creatorId: s.creator_id,
        channelHandle: profile?.handle ?? null,
        channelName: profile?.displayName ?? fresh?.name ?? s.channel_name ?? "Creator",
        channelAvatar: profile?.avatarUrl ?? fresh?.avatar ?? s.channel_avatar ?? null,
        latestUploadAt: fresh?.uploadAt ?? null,
        subscribedAt: s.created_at,
      };
    });

    // Most recent public upload first; creators with no public uploads last,
    // tie-broken by subscription date (newest follow first).
    result.sort((a, b) => {
      if (a.latestUploadAt && b.latestUploadAt) {
        return b.latestUploadAt.localeCompare(a.latestUploadAt);
      }
      if (a.latestUploadAt) return -1;
      if (b.latestUploadAt) return 1;
      return b.subscribedAt.localeCompare(a.subscribedAt);
    });

    return result;
  });
