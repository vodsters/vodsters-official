import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Accounts excluded from every retention number (owner/test accounts). */
const EXCLUDED_EMAILS = new Set([
  "santyofff@gmail.com",
  "santyoffcontacto@gmail.com",
  "santyoffcontacto5@gmail.com",
  "gioudycontact@gmail.com",
]);

/** Records that the signed-in user was active today (one row per user per day). */
export const pingActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const day = new Date().toISOString().slice(0, 10);
    await supabaseAdmin
      .from("user_activity_days")
      .upsert({ user_id: context.userId, day }, { onConflict: "user_id,day", ignoreDuplicates: true });
    return { ok: true };
  });

export type RetentionData = {
  logStart: string | null;
  weeks: { week: string; active: number; partial: boolean; estimated: boolean }[];
  cohorts: { month: string; size: number; cells: { pct: number; partial: boolean }[] }[];
};

function weekStart(d: Date): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - dow);
  return x.toISOString().slice(0, 10);
}

const WEEK_MS = 7 * 86400000;

export const adminRetention = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<RetentionData> => {
    const { assertAdmin, loadAuthUsers } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const users = await loadAuthUsers();
    const excluded = new Set(users.filter((u) => EXCLUDED_EMAILS.has(u.email.toLowerCase())).map((u) => u.id));
    const signup = new Map(users.filter((u) => !excluded.has(u.id)).map((u) => [u.id, u.createdAt]));

    const [views, comments, pods, subs, votes, days] = await Promise.all([
      supabaseAdmin.from("podcast_views").select("user_id, created_at, last_watched_at").not("user_id", "is", null),
      supabaseAdmin.from("podcast_comments").select("user_id, created_at"),
      supabaseAdmin.from("podcasts").select("user_id, created_at"),
      supabaseAdmin.from("subscriptions").select("subscriber_id, created_at"),
      supabaseAdmin.from("podcast_votes").select("user_id, created_at, updated_at"),
      supabaseAdmin.from("user_activity_days").select("user_id, day"),
    ]);

    const active = new Map<string, Set<string>>(); // week -> users
    const activeMonth = new Map<string, Set<string>>(); // YYYY-MM -> users
    const add = (uid: string | null, ts: string | null) => {
      if (!uid || !ts || !signup.has(uid)) return;
      const d = new Date(ts);
      const w = weekStart(d);
      let s = active.get(w);
      if (!s) active.set(w, (s = new Set()));
      s.add(uid);
      const m = d.toISOString().slice(0, 7);
      let sm = activeMonth.get(m);
      if (!sm) activeMonth.set(m, (sm = new Set()));
      sm.add(uid);
    };
    for (const r of views.data ?? []) { add(r.user_id, r.created_at); add(r.user_id, r.last_watched_at); }
    for (const r of comments.data ?? []) add(r.user_id, r.created_at);
    for (const r of pods.data ?? []) add(r.user_id, r.created_at);
    for (const r of subs.data ?? []) add(r.subscriber_id, r.created_at);
    for (const r of votes.data ?? []) { add(r.user_id, r.created_at); add(r.user_id, r.updated_at); }
    let logStart: string | null = null;
    for (const r of days.data ?? []) {
      add(r.user_id, r.day + "T00:00:00Z");
      if (!logStart || r.day < logStart) logStart = r.day;
    }
    const logWeek = logStart ? weekStart(new Date(logStart + "T00:00:00Z")) : null;

    const now = weekStart(new Date());
    const signupWeeks = [...signup.values()].map((c) => weekStart(new Date(c)));
    const first = [...active.keys(), ...signupWeeks].sort()[0] ?? now;

    const allWeeks: string[] = [];
    for (let t = Date.parse(first); t <= Date.parse(now); t += WEEK_MS) {
      allWeeks.push(new Date(t).toISOString().slice(0, 10));
    }

    const weeks = allWeeks
      .map((w) => ({
        week: w,
        active: active.get(w)?.size ?? 0,
        partial: w === now,
        estimated: !logWeek || w < logWeek,
      }))
      .reverse();

    const nowMonth = new Date().toISOString().slice(0, 7);
    const addMonths = (m: string, k: number) => {
      const y = Number(m.slice(0, 4));
      const mo = Number(m.slice(5, 7));
      const d = new Date(Date.UTC(y, mo - 1 + k, 1));
      return d.toISOString().slice(0, 7);
    };
    const cohortMembers = new Map<string, string[]>();
    for (const [uid, c] of signup) {
      const m = new Date(c).toISOString().slice(0, 7);
      (cohortMembers.get(m) ?? cohortMembers.set(m, []).get(m)!).push(uid);
    }
    const cohorts = [...cohortMembers.keys()].sort().map((m) => {
      const members = cohortMembers.get(m)!;
      const cells: { pct: number; partial: boolean }[] = [];
      for (let k = 0; ; k++) {
        const target = addMonths(m, k);
        if (target > nowMonth) break;
        const s = activeMonth.get(target);
        const n = s ? members.filter((u) => s.has(u)).length : 0;
        cells.push({ pct: Math.round((n / members.length) * 100), partial: target === nowMonth });
      }
      return { month: m, size: members.length, cells };
    });

    return { logStart, weeks, cohorts };
  });
