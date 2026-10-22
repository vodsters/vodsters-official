import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AdminVerificationRow = {
  userId: string;
  email: string;
  status: string;
  attempts: number;
  sessionStartedAt: string | null;
  diditSessionId: string | null;
  lastDecisionReason: string | null;
  consentAt: string | null;
  uploadBlocked: boolean;
  activeBanId: string | null;
  activeBanNumber: number | null;
  activeBanExpiresAt: string | null;
};

const idSchema = z.object({ userId: z.string().uuid() });
const banSchema = z.object({
  userId: z.string().uuid(),
  note: z.string().max(500).optional(),
});
const liftSchema = z.object({ banId: z.string().uuid() });

export type VerificationFunnelTotals = {
  opened: number;
  started: number;
  approved: number;
  rejected: number;
  needsReview: number;
  finished: number;
};

export type VerificationFunnelWeek = VerificationFunnelTotals & { weekStart: string };

export type VerificationFunnel = {
  totals: VerificationFunnelTotals;
  weeks: VerificationFunnelWeek[];
};

/** Last 12 weeks, most recent first, weeks starting Monday (UTC). */
function weekBuckets(): string[] {
  const starts: string[] = [];
  const now = new Date();
  const day = (now.getUTCDay() + 6) % 7; // Monday = 0
  const monday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day),
  );
  for (let i = 0; i < 12; i++) {
    starts.push(monday.toISOString());
    monday.setUTCDate(monday.getUTCDate() - 7);
  }
  return starts;
}

type FunnelCounts = {
  opened: number;
  started: number;
  approved: number;
  rejected: number;
  needsReview: number;
};

function emptyCounts(): FunnelCounts {
  return { opened: 0, started: 0, approved: 0, rejected: 0, needsReview: 0 };
}

/** KYC funnel counts for the admin Verification tab. */
export const adminVerificationFunnel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<VerificationFunnel> => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const since = new Date(Date.now() - 12 * 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabaseAdmin
      .from("verification_events")
      .select("user_id, kind, created_at")
      .gte("created_at", since);
    if (error) throw new Error(error.message);

    const weeks = weekBuckets();
    const countsByWeek = new Map<string, FunnelCounts>(weeks.map((w) => [w, emptyCounts()]));
    // "Opened" counts unique people: distinct across the range, one per week.
    const openersByWeek = new Map<string, Set<string>>(weeks.map((w) => [w, new Set<string>()]));
    const distinctOpeners = new Set<string>();
    const totals = emptyCounts();

    const weekOf = (createdAt: string): string | null => {
      const at = new Date(createdAt).getTime();
      for (const week of weeks) {
        if (at >= new Date(week).getTime()) return week;
      }
      return null;
    };

    for (const row of data ?? []) {
      const kind = row.kind as string;
      if (kind === "gate_opened") {
        distinctOpeners.add(row.user_id);
        const week = weekOf(row.created_at);
        if (week) openersByWeek.get(week)?.add(row.user_id);
        continue;
      }
      const field =
        kind === "session_started"
          ? "started"
          : kind === "decision_approved"
            ? "approved"
            : kind === "decision_rejected"
              ? "rejected"
              : kind === "decision_needs_review"
                ? "needsReview"
                : null;
      if (!field) continue;
      totals[field] += 1;
      const week = weekOf(row.created_at);
      if (week) {
        const counts = countsByWeek.get(week);
        if (counts) counts[field] += 1;
      }
    }

    totals.opened = distinctOpeners.size;

    // Only show weeks from the first recorded event onward.
    let firstEventAt: number | null = null;
    for (const row of data ?? []) {
      const at = new Date(row.created_at).getTime();
      if (firstEventAt === null || at < firstEventAt) firstEventAt = at;
    }
    const visibleWeeks =
      firstEventAt !== null
        ? weeks.filter((w) => new Date(w).getTime() + 7 * 24 * 60 * 60 * 1000 > firstEventAt!)
        : [];

    const weekList: VerificationFunnelWeek[] = visibleWeeks.map((weekStart) => {
      const counts = countsByWeek.get(weekStart) ?? emptyCounts();
      const openers = openersByWeek.get(weekStart);
      return {
        weekStart,
        opened: openers?.size ?? 0,
        started: counts.started,
        approved: counts.approved,
        rejected: counts.rejected,
        needsReview: counts.needsReview,
        finished: counts.approved + counts.rejected + counts.needsReview,
      };
    });

    // The "Needs review" total is how many people are in review right now.
    const { count: inReviewNow, error: reviewError } = await supabaseAdmin
      .from("creator_verification")
      .select("user_id", { count: "exact", head: true })
      .eq("status", "needs_review");
    if (reviewError) throw new Error(reviewError.message);

    return {
      totals: {
        ...totals,
        finished: totals.approved + totals.rejected + totals.needsReview,
        needsReview: inReviewNow ?? 0,
      },
      weeks: weekList,
    };
  });


/** Lists every user's verification state for the admin Verification tab. */
export const adminListVerifications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminVerificationRow[]> => {
    const { assertAdmin, loadAuthUsers } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const users = await loadAuthUsers();
    const [{ data: rows }, { data: bans }, { data: uploaders }, { data: founders }] =
      await Promise.all([
        supabaseAdmin.from("creator_verification").select("*"),
        supabaseAdmin
          .from("identity_bans")
          .select("id, user_id, ban_number, expires_at")
          .is("lifted_at", null),
        supabaseAdmin.from("podcasts").select("user_id"),
        supabaseAdmin.from("user_badges").select("user_id").eq("badge", "founder"),
      ]);

    const emailByUser = new Map(users.map((u) => [u.id, u.email] as const));
    const banByUser = new Map((bans ?? []).map((b) => [b.user_id, b] as const));
    const founderIds = new Set((founders ?? []).map((f) => f.user_id));

    type CreatorVerificationDBRow = {
      user_id: string;
      status: string;
      attempts: number;
      session_started_at: string | null;
      didit_session_id: string | null;
      last_decision_reason: string | null;
      consent_at: string | null;
      upload_blocked: boolean;
    };

    const rowByUser = new Map(
      ((rows ?? []) as unknown as CreatorVerificationDBRow[]).map((r) => [r.user_id, r] as const),
    );

    // Everyone who has uploaded or is entitled to upload must appear, even
    // when no verification row exists yet (those count as not started).
    const userIds = new Set<string>([
      ...rowByUser.keys(),
      ...(uploaders ?? []).map((p) => p.user_id),
      ...founderIds,
    ]);

    const list = [...userIds].map((userId) => {
      const row = rowByUser.get(userId);
      const active = banByUser.get(userId);
      const status = row?.status ?? (founderIds.has(userId) ? "exempt" : "not_started");
      return {
        userId,
        email: emailByUser.get(userId) ?? "unknown",
        status,
        attempts: row?.attempts ?? 0,
        sessionStartedAt: row?.session_started_at ?? null,
        diditSessionId: row?.didit_session_id ?? null,
        lastDecisionReason: row?.last_decision_reason ?? null,
        consentAt: row?.consent_at ?? null,
        uploadBlocked: Boolean(row?.upload_blocked),
        activeBanId: active?.id ?? null,
        activeBanNumber: active ? Number(active.ban_number) : null,
        activeBanExpiresAt: (active?.expires_at as string | null) ?? null,
      };
    });

    // Needs-attention first, then alphabetically by email.
    const priority = (s: string) =>
      s === "needs_review" || s === "identity_banned"
        ? 0
        : s === "pending" || s === "rejected"
          ? 1
          : s === "not_started"
            ? 2
            : 3;
    return list.sort(
      (a, b) => priority(a.status) - priority(b.status) || a.email.localeCompare(b.email),
    );
  });


/** Manual override: approve a user without a Didit decision. */
export const adminApproveVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { getVerificationRow } = await import("./verification.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    await getVerificationRow(data.userId); // ensure the row exists
    const { error } = await supabaseAdmin
      .from("creator_verification")
      .update({ status: "approved", upload_blocked: false, updated_at: new Date().toISOString() })
      .eq("user_id", data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Clears the failed-attempt counter; rejected/review/expired go back to not started. */
export const adminResetVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { getVerificationRow } = await import("./verification.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const row = await getVerificationRow(data.userId);
    const restartable = ["not_started", "rejected", "needs_review", "expired"];
    const patch: { attempts: number; updated_at: string; status?: typeof row.status } = {
      attempts: 0,
      updated_at: new Date().toISOString(),
    };
    if (restartable.includes(row.status)) patch.status = "not_started";
    const { error } = await supabaseAdmin
      .from("creator_verification")
      .update(patch)
      .eq("user_id", data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Removes an exemption: the person must verify before their next upload. */
export const adminRemoveExemption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: updated, error } = await supabaseAdmin
      .from("creator_verification")
      .update({ status: "not_started", attempts: 0, updated_at: new Date().toISOString() })
      .eq("user_id", data.userId)
      .eq("status", "exempt")
      .select("user_id");
    if (error) throw new Error(error.message);
    if (!updated?.length) throw new Error("This person is not exempt.");
    return { ok: true };
  });

/** Identity ban: first ban 1 year, second permanent. Blocks uploads immediately. */
export const adminIdentityBan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => banSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { createIdentityBan } = await import("./verification.server");
    return createIdentityBan({
      userId: data.userId,
      createdBy: context.userId,
      note: data.note ?? null,
    });
  });

/** Lifts an active identity ban (removes the Didit blocklist entry, restores access). */
export const adminLiftBan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => liftSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { liftIdentityBan } = await import("./verification.server");
    await liftIdentityBan(data.banId);
    return { ok: true };
  });
