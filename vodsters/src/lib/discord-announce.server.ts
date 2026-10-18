/**
 * Posts a newly public, ready video to Discord exactly once.
 * Never throws: failures are logged so uploads/edits are never blocked.
 */
export async function announceIfEligible(podcastId: string): Promise<void> {
  try {
    const webhook = process.env["DISCORD_WEBHOOK_URL"];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Atomic claim: only one caller can flip the flag, so each video posts once.
    const { data: claimed, error } = await supabaseAdmin
      .from("podcasts")
      .update({ discord_announced_at: new Date().toISOString() } as never)
      .eq("id", podcastId)
      .eq("status", "ready")
      .eq("visibility", "Public")
      .is("discord_announced_at" as never, null)
      .select("id, user_id, channel_name, title")
      .maybeSingle();
    if (error) {
      console.error("[discord] claim failed:", error.message);
      return;
    }
    if (!claimed) return;

    const row = claimed as { id: string; user_id: string; channel_name: string | null; title: string };
    await notifySubscribers(supabaseAdmin, row);
    if (!webhook) {
      console.error("[discord] DISCORD_WEBHOOK_URL is not set; skipping announcement");
      return;
    }
    const { data: profile } = await supabaseAdmin
      .from("channel_profiles")
      .select("display_name, handle")
      .eq("user_id", row.user_id)
      .maybeSingle();
    const name = profile?.display_name || profile?.handle || row.channel_name || "a creator";

    const content = `New video from ${name}!\nhttps://vodsters.com/watch/${row.id}`;
    const res = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.error(`[discord] post failed [${res.status}]: ${await res.text()}`);
    }
  } catch (err) {
    console.error("[discord] announcement error:", err);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function notifySubscribers(admin: any, row: { id: string; user_id: string; title: string }) {
  try {
    const { data: subs, error } = await admin
      .from("subscriptions")
      .select("subscriber_id")
      .eq("creator_id", row.user_id)
      .eq("notify", "all");
    if (error) {
      console.error("[notify] subscriber lookup failed:", error.message);
      return;
    }
    const ids = [...new Set(((subs ?? []) as { subscriber_id: string }[]).map((s) => s.subscriber_id))].filter(
      (id) => id !== row.user_id,
    );
    if (ids.length === 0) return;
    const snippet = (row.title ?? "").slice(0, 140);
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500).map((uid) => ({
        user_id: uid,
        actor_id: row.user_id,
        type: "new_video",
        podcast_id: row.id,
        snippet,
      }));
      const { error: insErr } = await admin.from("notifications").insert(chunk);
      if (insErr) console.error("[notify] insert failed:", insErr.message);
    }
    // keep only newest 30 per user
    for (const uid of ids) {
      const { data: old } = await admin
        .from("notifications")
        .select("id")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .range(30, 1000);
      const oldIds = ((old ?? []) as { id: string }[]).map((o) => o.id);
      if (oldIds.length) await admin.from("notifications").delete().in("id", oldIds);
    }
  } catch (err) {
    console.error("[notify] new video notifications error:", err);
  }
}
