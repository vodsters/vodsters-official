import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type BadgeKind = "founder" | "verified";

/** Founder always renders before verified. */
export const BADGE_ORDER: BadgeKind[] = ["founder", "verified"];

export type BadgeMap = Record<string, BadgeKind[]>;

/** Public: every granted badge, keyed by user id. Small table, cached client-side. */
export const listAllBadges = createServerFn({ method: "GET" }).handler(async (): Promise<BadgeMap> => {
  const { createPublicClient } = await import("./public-client.server");
  const client = createPublicClient();
  const { data, error } = await client.from("user_badges").select("user_id, badge");
  if (error) throw new Error(error.message);

  const map: BadgeMap = {};
  for (const row of (data ?? []) as { user_id: string; badge: BadgeKind }[]) {
    const list = map[row.user_id] ?? [];
    list.push(row.badge);
    map[row.user_id] = list;
  }
  for (const key of Object.keys(map)) {
    map[key] = BADGE_ORDER.filter((b) => map[key]!.includes(b));
  }
  return map;
});

const toggleSchema = z.object({
  userId: z.string().uuid(),
  badge: z.enum(["founder", "verified"]),
  granted: z.boolean(),
});

/** Admin only: grant or remove a badge for a user. */
export const adminToggleBadge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => toggleSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (data.granted) {
      const { error } = await supabaseAdmin
        .from("user_badges")
        .upsert(
          { user_id: data.userId, badge: data.badge, granted_by: context.userId },
          { onConflict: "user_id,badge" },
        );
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("user_badges")
        .delete()
        .eq("user_id", data.userId)
        .eq("badge", data.badge);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export type AdminBadgeUser = {
  id: string;
  email: string;
  createdAt: string;
  badges: BadgeKind[];
};

/** Admin only: every registered account plus its badges. */
export const adminListBadgeUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminBadgeUser[]> => {
    const { assertAdmin, loadAuthUsers } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const users = await loadAuthUsers();
    const { data: rows } = await supabaseAdmin.from("user_badges").select("user_id, badge");

    const map = new Map<string, BadgeKind[]>();
    for (const row of (rows ?? []) as { user_id: string; badge: BadgeKind }[]) {
      map.set(row.user_id, [...(map.get(row.user_id) ?? []), row.badge]);
    }

    return users.map((u) => ({
      id: u.id,
      email: u.email,
      createdAt: u.createdAt,
      badges: BADGE_ORDER.filter((b) => (map.get(u.id) ?? []).includes(b)),
    }));
  });
