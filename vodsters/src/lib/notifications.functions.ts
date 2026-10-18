import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type NotificationType = "comment" | "reply" | "mention" | "new_video";

export type NotificationItem = {
  id: string;
  type: NotificationType;
  podcastId: string;
  commentId: string | null;
  snippet: string;
  read: boolean;
  createdAt: string;
  actor: {
    userId: string;
    name: string;
    handle: string | null;
    avatarUrl: string | null;
  };
};

export const listMyNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<NotificationItem[]> => {
    const { data: rows, error } = await context.supabase
      .from("notifications")
      .select("id, type, podcast_id, comment_id, snippet, read, created_at, actor_id")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) throw new Error(error.message);
    const list = rows ?? [];
    if (list.length === 0) return [];

    const actorIds = [...new Set(list.map((r) => r.actor_id as string))];
    const { data: profiles } = await context.supabase
      .from("channel_profiles")
      .select("user_id, display_name, handle, avatar_url")
      .in("user_id", actorIds);

    const byId = new Map<string, NotificationItem["actor"]>();
    for (const p of profiles ?? []) {
      byId.set(p.user_id as string, {
        userId: p.user_id as string,
        name: (p.display_name as string) || "Vodsters user",
        handle: (p.handle as string) ?? null,
        avatarUrl: (p.avatar_url as string | null) ?? null,
      });
    }

    return list.map((row) => ({
      id: row.id as string,
      type: row.type as NotificationType,
      podcastId: row.podcast_id as string,
      commentId: (row.comment_id as string | null) ?? null,
      snippet: (row.snippet as string) ?? "",
      read: Boolean(row.read),
      createdAt: row.created_at as string,
      actor:
        byId.get(row.actor_id as string) ?? {
          userId: row.actor_id as string,
          name: "Vodsters user",
          handle: null,
          avatarUrl: null,
        },
    }));
  });

export const getUnreadNotificationCount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ count: number }> => {
    const { count, error } = await context.supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .eq("read", false);

    if (error) throw new Error(error.message);
    return { count: count ?? 0 };
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ ids: z.array(z.string().uuid()).optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("notifications")
      .update({ read: true })
      .eq("user_id", context.userId);

    if (data.ids && data.ids.length > 0) query = query.in("id", data.ids);
    else query = query.eq("read", false);

    const { error } = await query;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), read: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("notifications")
      .update({ read: data.read })
      .eq("id", data.id)
      .eq("user_id", context.userId);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("notifications")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);

    if (error) throw new Error(error.message);
    return { ok: true };
  });
