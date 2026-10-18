import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const REPORT_REASONS = [
  { value: "spam", label: "Spam" },
  { value: "harmful", label: "Harmful or dangerous" },
  { value: "sexual", label: "Sexual content" },
  { value: "hateful", label: "Hateful or abusive" },
  { value: "other", label: "Other" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];
export type ReportTargetType = "video" | "comment";

export type AdminReportGroup = {
  targetType: ReportTargetType;
  targetId: string;
  podcastId: string | null;
  count: number;
  reasons: { reason: ReportReason; count: number }[];
  reporters: string[];
  firstReportedAt: string;
  lastReportedAt: string;
  status: "open" | "resolved";
  contentTitle: string;
  contentPreview: string | null;
  exists: boolean;
};

const reasonSchema = z.enum(["spam", "harmful", "sexual", "hateful", "other"]);

export const submitReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        targetType: z.enum(["video", "comment"]),
        targetId: z.string().uuid(),
        podcastId: z.string().uuid().nullable().optional(),
        reason: reasonSchema,
        note: z.string().trim().max(500).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("content_reports").insert({
      reporter_id: context.userId,
      target_type: data.targetType,
      target_id: data.targetId,
      podcast_id: data.podcastId ?? null,
      reason: data.reason,
      note: data.note?.length ? data.note : null,
    });

    if (error) {
      if (error.code === "23505") return { ok: true, duplicate: true };
      throw new Error(error.message);
    }
    return { ok: true, duplicate: false };
  });

export const adminListReports = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ includeResolved: z.boolean().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<AdminReportGroup[]> => {
    const { assertAdmin, loadAuthUsers } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);

    let query = context.supabase
      .from("content_reports")
      .select("id, reporter_id, target_type, target_id, podcast_id, reason, note, status, created_at")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (!data.includeResolved) query = query.eq("status", "open");

    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    const list = rows ?? [];
    if (list.length === 0) return [];

    const emails = new Map((await loadAuthUsers()).map((u) => [u.id, u.email] as const));

    const videoIds = [
      ...new Set(list.filter((r) => r.target_type === "video").map((r) => r.target_id)),
    ];
    const commentIds = [
      ...new Set(list.filter((r) => r.target_type === "comment").map((r) => r.target_id)),
    ];

    const videoTitles = new Map<string, string>();
    if (videoIds.length > 0) {
      const { data: pods } = await context.supabase
        .from("podcasts")
        .select("id, title")
        .in("id", videoIds);
      for (const p of pods ?? []) videoTitles.set(p.id, p.title);
    }

    const comments = new Map<string, { body: string; podcastId: string }>();
    if (commentIds.length > 0) {
      const { data: cs } = await context.supabase
        .from("podcast_comments")
        .select("id, body, podcast_id")
        .in("id", commentIds);
      for (const c of cs ?? []) comments.set(c.id, { body: c.body, podcastId: c.podcast_id });
    }

    const groups = new Map<string, AdminReportGroup>();
    const reasonCounts = new Map<string, Map<string, number>>();

    for (const row of list) {
      const key = `${row.target_type}:${row.target_id}`;
      const comment = comments.get(row.target_id);
      const existing = groups.get(key);
      const reporterEmail = emails.get(row.reporter_id) ?? "unknown";

      if (!existing) {
        const isVideo = row.target_type === "video";
        groups.set(key, {
          targetType: row.target_type as ReportTargetType,
          targetId: row.target_id,
          podcastId: isVideo ? row.target_id : (comment?.podcastId ?? row.podcast_id),
          count: 1,
          reasons: [],
          reporters: [reporterEmail],
          firstReportedAt: row.created_at,
          lastReportedAt: row.created_at,
          status: row.status === "open" ? "open" : "resolved",
          contentTitle: isVideo
            ? (videoTitles.get(row.target_id) ?? "Deleted video")
            : (videoTitles.get(comment?.podcastId ?? "") ?? "Comment"),
          contentPreview: isVideo ? null : (comment?.body ?? "(deleted comment)"),
          exists: isVideo ? videoTitles.has(row.target_id) : Boolean(comment),
        });
        reasonCounts.set(key, new Map([[row.reason, 1]]));
      } else {
        existing.count += 1;
        if (!existing.reporters.includes(reporterEmail)) existing.reporters.push(reporterEmail);
        if (row.created_at < existing.firstReportedAt) existing.firstReportedAt = row.created_at;
        if (row.created_at > existing.lastReportedAt) existing.lastReportedAt = row.created_at;
        if (row.status === "open") existing.status = "open";
        const counts = reasonCounts.get(key)!;
        counts.set(row.reason, (counts.get(row.reason) ?? 0) + 1);
      }
    }

    for (const [key, group] of groups) {
      const counts = reasonCounts.get(key)!;
      group.reasons = [...counts.entries()]
        .map(([reason, count]) => ({ reason: reason as ReportReason, count }))
        .sort((a, b) => b.count - a.count);
    }

    return [...groups.values()].sort(
      (a, b) => b.count - a.count || b.lastReportedAt.localeCompare(a.lastReportedAt),
    );
  });

/** Marks every report for a target as reviewed or dismissed. */
export const adminResolveReports = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        targetType: z.enum(["video", "comment"]),
        targetId: z.string().uuid(),
        status: z.enum(["reviewed", "dismissed"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);

    const { error } = await context.supabase
      .from("content_reports")
      .update({
        status: data.status,
        reviewed_by: context.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("target_type", data.targetType)
      .eq("target_id", data.targetId);

    if (error) throw new Error(error.message);
    return { ok: true };
  });
