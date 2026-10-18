import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AdminUser = {
  id: string;
  email: string;
  createdAt: string;
  uploads: number;
  banned: boolean;
  isAdmin: boolean;
};

export type AdminVideo = {
  id: string;
  title: string;
  uploaderId: string;
  uploaderEmail: string;
  channelName: string | null;
  createdAt: string;
  durationSeconds: number | null;
  cloudflareUid: string;
};

export type AdminComment = {
  id: string;
  body: string;
  authorId: string;
  authorEmail: string;
  podcastId: string;
  podcastTitle: string;
  createdAt: string;
};

/** Confirms the caller holds the admin role using the server-verified session. */
export const checkAdminAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_roles")
      .select("user_id")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { admin: Boolean(data) };

  });

export const adminListUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminUser[]> => {
    const { assertAdmin, loadAuthUsers } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const users = await loadAuthUsers();
    const [{ data: podcasts }, { data: bans }, { data: roles }] = await Promise.all([
      supabaseAdmin.from("podcasts").select("user_id"),
      supabaseAdmin.from("banned_users").select("user_id"),
      supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin"),
    ]);

    const uploads = new Map<string, number>();
    for (const row of podcasts ?? []) {
      uploads.set(row.user_id, (uploads.get(row.user_id) ?? 0) + 1);
    }
    const bannedSet = new Set((bans ?? []).map((b) => b.user_id));
    const adminSet = new Set((roles ?? []).map((r) => r.user_id));

    return users.map((u) => ({
      id: u.id,
      email: u.email,
      createdAt: u.createdAt,
      uploads: uploads.get(u.id) ?? 0,
      banned: bannedSet.has(u.id),
      isAdmin: adminSet.has(u.id),
    }));
  });

export const adminListVideos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminVideo[]> => {
    const { assertAdmin, loadAuthUsers } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);

    const { data, error } = await context.supabase
      .from("podcasts")
      .select("id, title, user_id, channel_name, created_at, duration_seconds, cloudflare_uid")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const emails = new Map((await loadAuthUsers()).map((u) => [u.id, u.email] as const));

    return (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      uploaderId: row.user_id,
      uploaderEmail: emails.get(row.user_id) ?? "unknown",
      channelName: row.channel_name,
      createdAt: row.created_at,
      durationSeconds: row.duration_seconds,
      cloudflareUid: row.cloudflare_uid,
    }));
  });

/** Total views summed across every video on the platform. */
export const adminTotalViews = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<number> => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);

    const { data, error } = await context.supabase
      .from("podcasts")
      .select("views");
    if (error) throw new Error(error.message);

    return (data ?? []).reduce((sum, row) => sum + (row.views ?? 0), 0);
  });

export const adminListComments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminComment[]> => {
    const { assertAdmin, loadAuthUsers } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);

    const { data, error } = await context.supabase
      .from("podcast_comments")
      .select("id, body, user_id, podcast_id, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);

    const ids = [...new Set((data ?? []).map((c) => c.podcast_id))];
    const titles = new Map<string, string>();
    if (ids.length > 0) {
      const { data: pods } = await context.supabase
        .from("podcasts")
        .select("id, title")
        .in("id", ids);
      for (const p of pods ?? []) titles.set(p.id, p.title);
    }

    const emails = new Map((await loadAuthUsers()).map((u) => [u.id, u.email] as const));

    return (data ?? []).map((row) => ({
      id: row.id,
      body: row.body,
      authorId: row.user_id,
      authorEmail: emails.get(row.user_id) ?? "unknown",
      podcastId: row.podcast_id,
      podcastTitle: titles.get(row.podcast_id) ?? "Unknown video",
      createdAt: row.created_at,
    }));
  });

export const adminDeleteVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin, purgePodcasts } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    await purgePodcasts([data.id]);
    return { ok: true };
  });

export const adminDeleteComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    await supabaseAdmin.from("notifications").delete().eq("comment_id", data.id);
    await supabaseAdmin.from("podcast_comments").delete().eq("parent_id", data.id);
    const { error } = await supabaseAdmin.from("podcast_comments").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminBanUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ userId: z.string().uuid(), email: z.string().max(320).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin, purgePodcasts, isTargetAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);

    if (data.userId === context.userId) throw new Error("You cannot ban your own account.");
    if (await isTargetAdmin(data.userId)) throw new Error("Admin accounts cannot be banned.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    await supabaseAdmin.from("banned_users").upsert({
      user_id: data.userId,
      email: data.email ?? null,
      banned_by: context.userId,
    });

    // Remove all of their content.
    const { data: pods } = await supabaseAdmin
      .from("podcasts")
      .select("id")
      .eq("user_id", data.userId);
    await purgePodcasts((pods ?? []).map((p) => p.id));

    const { data: comments } = await supabaseAdmin
      .from("podcast_comments")
      .select("id")
      .eq("user_id", data.userId);
    const commentIds = (comments ?? []).map((c) => c.id);
    if (commentIds.length > 0) {
      await supabaseAdmin.from("notifications").delete().in("comment_id", commentIds);
    }
    await supabaseAdmin.from("notifications").delete().eq("actor_id", data.userId);
    await supabaseAdmin.from("podcast_comments").delete().eq("user_id", data.userId);

    // Sign-in stays technically possible so the app can show the suspension
    // message instead of a generic OAuth failure; the ban row blocks all access.
    await supabaseAdmin.auth.admin.updateUserById(data.userId, { ban_duration: "none" });

    return { ok: true };
  });
