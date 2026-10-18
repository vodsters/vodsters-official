import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { VerificationRow, VerificationStatus } from "./verification.server";

export type PendingStage = "submitted" | "unfinished" | "unknown";

export type MyVerificationState = {
  status: VerificationStatus;
  attempts: number;
  canUpload: boolean;
  canStart: boolean;
  /** Existing open session the user can continue. */
  resumeUrl: string | null;
  /** Hosted URL of a session created by this call. */
  startUrl: string | null;
  /** While pending: did the user submit, or just open and leave? */
  pendingStage: PendingStage;
  /** KYC switched off: has the user accepted the one-time upload confirmation? */
  confirmed?: boolean;
};

export const CONSENT_VERSION = "2026-09-22-v3";

function canStartNewSession(status: VerificationStatus, attempts: number): boolean {
  if (status === "pending" || status === "needs_review") return false;
  if (status === "identity_banned" || status === "approved" || status === "exempt") return false;
  return attempts < 3;
}

function toState(row: VerificationRow, canUpload: boolean): MyVerificationState {
  return {
    status: row.status,
    attempts: row.attempts,
    canUpload,
    canStart: canStartNewSession(row.status, row.attempts),
    resumeUrl: null,
    startUrl: null,
    pendingStage: "unknown",
  };
}

async function kycOn(): Promise<boolean> {
  const { KYC_ENABLED } = await import("./kyc-config");
  return KYC_ENABLED;
}

/** One funnel tick: this person saw the verification gate. Fire-and-forget. */
export const logGateOpened = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<void> => {
    if (!(await kycOn())) return;
    const { logVerificationEvent } = await import("./verification.server");
    await logVerificationEvent(context.userId, "gate_opened");
  });

/** The user's own verification state, for the upload gate. */
export const getMyVerification = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyVerificationState> => {
    const {
      getVerificationRow,
      isUploadAllowed,
      hasUploadConfirmation,
      isUnverifiedUploadTestingEnabled,
    } = await import("./verification.server");
    if (isUnverifiedUploadTestingEnabled()) {
      const canUpload = await isUploadAllowed(context.userId);
      return {
        status: canUpload ? "not_started" : "identity_banned",
        attempts: 0,
        canUpload,
        canStart: false,
        resumeUrl: null,
        startUrl: null,
        pendingStage: "unknown",
      };
    }
    const row = await getVerificationRow(context.userId);
    const canUpload = await isUploadAllowed(context.userId);
    if (!(await kycOn())) {
      return {
        ...toState(row, canUpload),
        canStart: false,
        confirmed: await hasUploadConfirmation(context.userId),
      };
    }
    return toState(row, canUpload);
  });

const startSchema = z.object({
  consentVersion: z.string().min(1).max(40),
  /** Where Didit sends the user back; validated to our own hosts. */
  callback: z.string().url().refine((url) => {
    try {
      const host = new URL(url).hostname;
      return (
        host === "vodsters.com" ||
        host === "www.vodsters.com" ||
        host === "localhost"
      );
    } catch {
      return false;
    }
  }, "Invalid callback origin"),
  language: z.enum(["en", "es"]).default("en"),
});

/**
 * Records consent and starts (or resumes) a Didit session. Returns the hosted
 * verification URL the browser must redirect to.
 */
export const startVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => startSchema.parse(input))
  .handler(async ({ data, context }): Promise<MyVerificationState> => {
    if (!(await kycOn())) throw new Error("Identity verification is not available.");
    const { getVerificationRow, isUploadAllowed, applyDecision } = await import("./verification.server");
    const {
      createVerificationSession,
      getSessionDecision,
      isDiditStatusOpen,
      isDiditStatusExpired,
      isDiditStatusUnfinished,
      isDecisionPastExpiry,
      diditHostedUrl,
      decisionIndicatesFaceBlocklist,
    } = await import("./didit.server");


    const row = await getVerificationRow(context.userId);

    if (row.status === "approved" || row.status === "exempt") {
      return toState(row, await isUploadAllowed(context.userId));
    }
    if (row.status === "needs_review" || row.status === "identity_banned" || row.upload_blocked) {
      return { ...toState(row, false), canStart: false };
    }
    if (row.attempts >= 3 && row.status !== "pending") {
      return { ...toState(row, false), canStart: false };
    }

    // A pending user returns: reuse the open Didit session when it is still
    // valid; if Didit says it expired or was abandoned, mark it expired (never
    // an attempt) and fall through to a fresh session.
    if (row.status === "pending" && row.didit_session_id) {
      try {
        const decision = await getSessionDecision(row.didit_session_id);
        const expired =
          isDiditStatusExpired(decision.status) || isDecisionPastExpiry(decision);
        if (isDiditStatusOpen(decision.status) && !expired) {
          return {
            status: "pending",
            attempts: row.attempts,
            canUpload: false,
            canStart: false,
            resumeUrl: diditHostedUrl(decision),
            startUrl: null,
            pendingStage: isDiditStatusUnfinished(decision.status) ? "unfinished" : "submitted",
          };
        }
        if (expired) {
          await applyDecision(context.userId, { kind: "expired" }, row.didit_session_id);
        } else {
          // A final decision arrived but was never applied (missed webhook).
          await applyDecision(
            context.userId,
            decision.status === "Approved"
              ? { kind: "approved", userUuid: decision.user_uuid ?? decision.vendor_user_id ?? null }
              : decision.status === "In Review"
                ? { kind: "in_review" }
                : {
                    kind: "declined",
                    blocklisted: decisionIndicatesFaceBlocklist(decision),
                    reason: decision.decline_reason ?? null,
                  },
            row.didit_session_id,
          );
          const updated = await getVerificationRow(context.userId);
          return toState(updated, await isUploadAllowed(context.userId));
        }
      } catch (error) {
        // Didit unreachable: the user can retry later rather than losing state.
        console.error("[verification] resume lookup failed", error);
        return {
          status: "pending",
          attempts: row.attempts,
          canUpload: false,
          canStart: false,
          resumeUrl: null,
          startUrl: null,
          pendingStage: "unknown",
        };
      }
    }


    const nowIso = new Date().toISOString();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const session = await createVerificationSession({
      vendorData: context.userId,
      callback: data.callback,
      language: data.language,
    });

    const { error } = await supabaseAdmin
      .from("creator_verification")
      .update({
        status: "pending",
        didit_session_id: session.session_id,
        session_started_at: nowIso,
        consent_at: nowIso,
        consent_version: data.consentVersion,
        updated_at: nowIso,
      })
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);

    const { logVerificationEvent } = await import("./verification.server");
    await logVerificationEvent(context.userId, "session_started");

    return {
      status: "pending",
      attempts: row.attempts,
      canUpload: false,
      canStart: false,
      resumeUrl: null,
      startUrl: diditHostedUrl(session),
      pendingStage: "unknown",
    };
  });


/** Poll target for the "checking your verification" state after returning. */
export const pollMyVerification = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyVerificationState> => {
    const { getVerificationRow, isUploadAllowed } = await import("./verification.server");
    const row = await getVerificationRow(context.userId);
    return toState(row, await isUploadAllowed(context.userId));
  });

/**
 * One-time Didit lookup while the user is pending: were we waiting for a
 * result, or did they never finish? Also converges dead sessions (expired /
 * abandoned / a missed final decision) so the gate can move on. The 4-second
 * poll keeps hitting only our own database; this is called once on open.
 */
export const getPendingStage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyVerificationState> => {
    const { getVerificationRow, isUploadAllowed } = await import("./verification.server");
    if (!(await kycOn())) {
      return toState(await getVerificationRow(context.userId), await isUploadAllowed(context.userId));
    }
    const {
      getSessionDecision,
      isDiditStatusOpen,
      isDiditStatusExpired,
      isDiditStatusUnfinished,
      isDecisionPastExpiry,
      diditHostedUrl,
      decisionIndicatesFaceBlocklist,
    } = await import("./didit.server");

    const row = await getVerificationRow(context.userId);
    if (row.status !== "pending" || !row.didit_session_id) {
      return toState(row, await isUploadAllowed(context.userId));
    }

    try {
      const decision = await getSessionDecision(row.didit_session_id);
      if (isDiditStatusOpen(decision.status) && !isDecisionPastExpiry(decision)) {
        return {
          status: "pending",
          attempts: row.attempts,
          canUpload: false,
          canStart: false,
          resumeUrl: diditHostedUrl(decision),
          startUrl: null,
          pendingStage: isDiditStatusUnfinished(decision.status) ? "unfinished" : "submitted",
        };
      }
      if (isDiditStatusExpired(decision.status) || isDecisionPastExpiry(decision)) {
        const { applyDecision } = await import("./verification.server");
        await applyDecision(context.userId, { kind: "expired" }, row.didit_session_id);
      } else {
        // A final decision arrived but was never applied (missed webhook).
        const { applyDecision } = await import("./verification.server");
        await applyDecision(
          context.userId,
          decision.status === "Approved"
            ? { kind: "approved", userUuid: decision.user_uuid ?? decision.vendor_user_id ?? null }
            : decision.status === "In Review"
              ? { kind: "in_review" }
              : {
                  kind: "declined",
                  blocklisted: decisionIndicatesFaceBlocklist(decision),
                  reason: decision.decline_reason ?? null,
                },
          row.didit_session_id,
        );
      }
      const updated = await getVerificationRow(context.userId);
      return toState(updated, await isUploadAllowed(context.userId));
    } catch (error) {
      // Didit unreachable: keep the checking screen rather than losing state.
      console.error("[verification] pending-stage lookup failed", error);
      return toState(row, await isUploadAllowed(context.userId));
    }
  });

