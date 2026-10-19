import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type AuthUserSummary = { id: string; email: string; createdAt: string };

/** Throws unless the server-verified caller holds the admin role. */
export async function assertAdmin(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("user_id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");

}

export async function isTargetAdmin(userId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return Boolean(data);
}

/** Lists every auth account (paginated) with id, email and signup date. */
export async function loadAuthUsers(): Promise<AuthUserSummary[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const out: AuthUserSummary[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    for (const u of data.users) {
      out.push({ id: u.id, email: u.email ?? "(no email)", createdAt: u.created_at });
    }
    if (data.users.length < 200) break;
  }
  return out;
}

/** Deletes podcast rows, their R2 objects, and dependent rows. */
export async function purgePodcasts(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: rows } = await supabaseAdmin
    .from("podcasts")
    .select("id, user_id, r2_original_key, r2_media_prefix, r2_playback_key, r2_thumbnail_key")
    .in("id", ids);

  await supabaseAdmin.from("notifications").delete().in("podcast_id", ids);
  await supabaseAdmin.from("podcast_comments").delete().in("podcast_id", ids);
  await supabaseAdmin.from("podcast_votes").delete().in("podcast_id", ids);
  await supabaseAdmin.from("podcast_views").delete().in("podcast_id", ids);

  const { error } = await supabaseAdmin.from("podcasts").delete().in("id", ids);
  if (error) throw new Error(error.message);

  const { deleteR2Object, deleteR2Prefix } = await import("./r2-upload.server");
  for (const row of rows ?? []) {
    const deletes: Promise<unknown>[] = [];
    if (row.r2_original_key) {
      deletes.push(deleteR2Object({ userId: row.user_id, objectKey: row.r2_original_key, bucket: "originals" }));
    }
    if (row.r2_media_prefix) {
      deletes.push(deleteR2Prefix({ userId: row.user_id, prefix: row.r2_media_prefix }));
    } else {
      for (const key of [row.r2_playback_key, row.r2_thumbnail_key]) {
        if (key) deletes.push(deleteR2Object({ userId: row.user_id, objectKey: key, bucket: "media" }));
      }
    }
    await Promise.allSettled(deletes);
  }
}
