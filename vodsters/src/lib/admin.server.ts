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

/** Deletes podcasts from the database and Cloudflare Stream, plus dependent rows. */
export async function purgePodcasts(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { deleteVideo } = await import("./cloudflare-stream.server");

  const { data: rows } = await supabaseAdmin
    .from("podcasts")
    .select("id, cloudflare_uid")
    .in("id", ids);

  await supabaseAdmin.from("notifications").delete().in("podcast_id", ids);
  await supabaseAdmin.from("podcast_comments").delete().in("podcast_id", ids);
  await supabaseAdmin.from("podcast_votes").delete().in("podcast_id", ids);
  await supabaseAdmin.from("podcast_views").delete().in("podcast_id", ids);

  const { error } = await supabaseAdmin.from("podcasts").delete().in("id", ids);
  if (error) throw new Error(error.message);

  for (const row of rows ?? []) {
    if (row.cloudflare_uid) {
      try {
        await deleteVideo(row.cloudflare_uid);
      } catch (err) {
        console.error("[admin] Cloudflare delete failed", row.cloudflare_uid, err);
      }
    }
  }
}
