// Server-only verification state machine. Shared by the webhook, the resume
// flow, the admin overrides and the ban cron so transitions stay consistent.

export type VerificationStatus =
  | "not_started"
  | "pending"
  | "approved"
  | "rejected"
  | "needs_review"
  | "expired"
  | "identity_banned"
  | "exempt";

export const MAX_ATTEMPTS = 3;

/** Statuses that allow uploading. */
export const UPLOAD_ALLOWED_STATUSES: VerificationStatus[] = ["approved", "exempt"];

/** Local/dev-only opt-in. Never expose this server environment variable to the client. */
function unverifiedUploadTestingEnabled(): boolean {
  return (
    process.env["APP_ENV"] === "development" &&
    process.env["ALLOW_UNVERIFIED_UPLOADS"] === "true"
  );
}

/** Server handlers can use this to skip KYC-only status lookups in local testing. */
export function isUnverifiedUploadTestingEnabled(): boolean {
  return unverifiedUploadTestingEnabled();
}

export type VerificationRow = {
  user_id: string;
  status: VerificationStatus;
  attempts: number;
  didit_session_id: string | null;
  didit_user_uuid: string | null;
  session_started_at: string | null;
  last_decision_reason: string | null;
  consent_at: string | null;
  consent_version: string | null;
  upload_blocked: boolean;
};

/** Reads (or lazily creates) the verification row for a user. */
export async function getVerificationRow(userId: string): Promise<VerificationRow> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("creator_verification")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (data) return data as unknown as VerificationRow;
  const { data: created, error } = await supabaseAdmin
    .from("creator_verification")
    .insert({ user_id: userId })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return created as unknown as VerificationRow;
}

/**
 * True when the user may start an upload: an approving status and no
 * un-lifted identity ban row. Checked on the server before every upload.
 */
export async function isUploadAllowed(userId: string): Promise<boolean> {
  console.log("[UPLOAD 1] Checking KYC configuration");

  const { KYC_ENABLED } = await import("./kyc-config");
  const testingEnabled = unverifiedUploadTestingEnabled();

  console.log("[UPLOAD 2] Configuration", {
    KYC_ENABLED,
    testingEnabled,
  });

  if (!KYC_ENABLED || testingEnabled) {
    console.log("[UPLOAD 3] Checking identity block");
    const blocked = await isIdentityBlocked(userId);

    console.log("[UPLOAD 4] Identity block result", { blocked });

    return !blocked;
  }

  console.log("[UPLOAD 5] Getting verification row");
  const row = await getVerificationRow(userId);

  console.log("[UPLOAD 6] Verification row retrieved", {
    status: row.status,
    upload_blocked: row.upload_blocked,
  });

  if (!(UPLOAD_ALLOWED_STATUSES as string[]).includes(row.status)) {
    console.log("[UPLOAD 7] Upload denied: status not allowed", {
      status: row.status,
      allowedStatuses: UPLOAD_ALLOWED_STATUSES,
    });

    return false;
  }

  if (row.upload_blocked) {
    console.log("[UPLOAD 8] Upload denied: upload_blocked is true");
    return false;
  }

  console.log("[UPLOAD 9] Querying identity_bans");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: ban, error } = await supabaseAdmin
    .from("identity_bans")
    .select("id")
    .eq("user_id", userId)
    .is("lifted_at", null)
    .maybeSingle();

  if (error) {
    console.error("[UPLOAD ERROR] Failed to query identity_bans", {
      code: error.code,
      message: error.message,
    });

    throw new Error(`Unable to check identity ban status: ${error.message}`);
  }

  console.log("[UPLOAD 10] Identity ban query completed", {
    hasActiveBan: !!ban,
  });

  const allowed = !ban;

  console.log("[UPLOAD 11] Final upload permission", { allowed });

  return allowed;
}


/** True when an identity ban (status, upload block, or active ban row) applies. */
export async function isIdentityBlocked(userId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row, error: rowError } = await supabaseAdmin
    .from("creator_verification")
    .select("status, upload_blocked")
    .eq("user_id", userId)
    .maybeSingle();
  if (rowError) throw new Error(`Unable to check verification ban status: ${rowError.message}`);
  if (row && (row.status === "identity_banned" || row.upload_blocked)) return true;
  const { data: ban, error: banError } = await supabaseAdmin
    .from("identity_bans")
    .select("id")
    .eq("user_id", userId)
    .is("lifted_at", null)
    .limit(1)
    .maybeSingle();
  if (banError) throw new Error(`Unable to check identity ban status: ${banError.message}`);
  return !!ban;
}

/** Whether the user has accepted the one-time 18+/no-AI upload confirmation. */
export async function hasUploadConfirmation(userId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("upload_confirmations")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return !!data;
}

/** Throws a user-facing error when the caller may not upload. */
export async function assertUploadAllowed(userId: string): Promise<void> {
  const { KYC_ENABLED } = await import("./kyc-config");
  if (!KYC_ENABLED || unverifiedUploadTestingEnabled()) {
    if (await isIdentityBlocked(userId)) {
      throw new Error("Your account cannot upload videos. Contact support if you believe this is a mistake.");
    }
    return;
  }
  const allowed = await isUploadAllowed(userId);
  if (!allowed) {
    const row = await getVerificationRow(userId);
    if (row.status === "identity_banned" || row.upload_blocked) {
      throw new Error("Your account cannot upload videos. Contact support if you believe this is a mistake.");
    }
    throw new Error("You need to verify your identity before uploading. Open the upload page to start verification.");
  }
}

/** Funnel steps recorded for the admin KYC funnel. */
export type VerificationEventKind =
  | "gate_opened"
  | "session_started"
  | "decision_approved"
  | "decision_rejected"
  | "decision_needs_review";

/**
 * Appends one funnel event. Analytics must never break verification, so
 * failures are logged and swallowed.
 */
export async function logVerificationEvent(
  userId: string,
  kind: VerificationEventKind,
): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("verification_events")
      .insert({ user_id: userId, kind });
    if (error) console.error("[verification] event log failed", kind, error.message);
  } catch (error) {
    console.error("[verification] event log failed", kind, error);
  }
}

export type DiditOutcome =
  | { kind: "still_open" }
  | { kind: "approved"; userUuid: string | null }
  | { kind: "declined"; blocklisted: boolean; reason: string | null }
  | { kind: "in_review" }
  | { kind: "expired" };

/**
 * Applies a Didit decision to the user's row. `attempts` counts rejections;
 * the third rejection moves to needs_review (a human decides from there).
 * Returns the resulting status.
 */
export async function applyDecision(
  userId: string,
  outcome: DiditOutcome,
  _sessionId: string | null,
): Promise<VerificationStatus> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const patch: Partial<{
    status: VerificationStatus;
    attempts: number;
    didit_user_uuid: string | null;
    didit_session_id: string | null;
    last_decision_reason: string | null;
    updated_at: string;
  }> = { updated_at: new Date().toISOString() };
  let nextStatus: VerificationStatus = "not_started"; // every switch case assigns

  switch (outcome.kind) {
    case "approved":
      nextStatus = "approved";
      patch.status = nextStatus;
      if (outcome.userUuid) patch.didit_user_uuid = outcome.userUuid;
      break;
    case "declined": {
      if (outcome.blocklisted) {
        nextStatus = "identity_banned";
        patch.status = nextStatus;
        patch.last_decision_reason = outcome.reason ?? "face_in_blocklist";
        break;
      }
      const row = await getVerificationRow(userId);
      const attempts = row.attempts + 1;
      patch.attempts = attempts;
      patch.last_decision_reason = outcome.reason;
      nextStatus = attempts >= MAX_ATTEMPTS ? "needs_review" : "rejected";
      patch.status = nextStatus;
      break;
    }
    case "in_review":
      nextStatus = "needs_review";
      patch.status = nextStatus;
      break;
    case "expired":
      nextStatus = "expired";
      patch.status = nextStatus;
      patch.didit_session_id = null;
      break;
  }

  const { error } = await supabaseAdmin
    .from("creator_verification")
    .update(patch)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  // Funnel: only final outcomes count as "finished" (expired is not one).
  if (nextStatus === "approved") await logVerificationEvent(userId, "decision_approved");
  else if (nextStatus === "rejected" || nextStatus === "identity_banned")
    await logVerificationEvent(userId, "decision_rejected");
  else if (nextStatus === "needs_review")
    await logVerificationEvent(userId, "decision_needs_review");

  return nextStatus;
}

/**
 * Identity ban: removes upload access for this account. With a Didit session
 * it also adds the face to Didit's blocklist; without one (exempt founders)
 * it is account-only. First ban one year, second permanent.
 */
export async function createIdentityBan(params: {
  userId: string;
  createdBy: string;
  note?: string | null;
}): Promise<{ banNumber: number; permanent: boolean; blocklistEntryId: string | null }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { addSessionFaceToBlocklist } = await import("./didit.server");

  const row = await getVerificationRow(params.userId);
  const previous = await supabaseAdmin
    .from("identity_bans")
    .select("id")
    .eq("user_id", params.userId);
  const banNumber = (previous.data?.length ?? 0) + 1;
  const permanent = banNumber >= 2;
  const expiresAt = permanent
    ? null
    : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

  let blocklistEntryId: string | null = null;
  if (row.didit_session_id && row.status !== "exempt") {
    blocklistEntryId = await addSessionFaceToBlocklist(row.didit_session_id);
  }

  const { error } = await supabaseAdmin.from("identity_bans").insert({
    user_id: params.userId,
    didit_session_id: row.didit_session_id,
    didit_blocklist_entry_id: blocklistEntryId,
    ban_number: banNumber,
    expires_at: expiresAt,
    created_by: params.createdBy,
    note: params.note ?? null,
  });
  if (error) throw new Error(error.message);

  const { error: updateError } = await supabaseAdmin
    .from("creator_verification")
    .update({
      status: "identity_banned",
      upload_blocked: true,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", params.userId);
  if (updateError) throw new Error(updateError.message);

  return { banNumber, permanent, blocklistEntryId };
}

/** Lifts a ban: removes the Didit blocklist entry and restores upload access. */
export async function liftIdentityBan(banId: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { removeBlocklistEntry, getFaceBlocklistUuid } = await import("./didit.server");

  const { data: ban } = await supabaseAdmin
    .from("identity_bans")
    .select("*")
    .eq("id", banId)
    .maybeSingle();
  if (!ban) throw new Error("Ban not found");
  if (ban.lifted_at) return;

  if (ban.didit_blocklist_entry_id) {
    const listUuid = await getFaceBlocklistUuid();
    await removeBlocklistEntry(listUuid, ban.didit_blocklist_entry_id);
  }

  await supabaseAdmin.from("identity_bans").update({ lifted_at: new Date().toISOString() }).eq("id", banId);

  // Restore the previous state: approved when they had a passing verification,
  // otherwise back to a state where they can try again.
  const row = await getVerificationRow(ban.user_id);
  const restore = row.didit_user_uuid ? "approved" : "not_started";
  await supabaseAdmin
    .from("creator_verification")
    .update({ status: restore, upload_blocked: false, updated_at: new Date().toISOString() })
    .eq("user_id", ban.user_id);
}

/** Daily job: expire 1-year bans, remove their blocklist entries, restore access. */
export async function expireDueIdentityBans(): Promise<{ expired: number }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: due } = await supabaseAdmin
    .from("identity_bans")
    .select("id")
    .is("lifted_at", null)
    .not("expires_at", "is", null)
    .lt("expires_at", new Date().toISOString());
  let expired = 0;
  for (const ban of due ?? []) {
    try {
      await liftIdentityBan(ban.id);
      expired++;
    } catch (error) {
      console.error("[verification] ban expiry failed", ban.id, error);
    }
  }
  return { expired };
}
