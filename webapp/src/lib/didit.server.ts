// Server-only Didit client. Never import from client-reachable code.
// API docs: https://docs.didit.me (Sessions API v3, Management API v3).

const DIDIT_BASE = "https://verification.didit.me/v3";

/** Didit session lifecycle statuses we treat as "still open". */
export const DIDIT_OPEN_STATUSES = [
  "Not Started",
  "In Progress",
  "Awaiting User",
  "Resubmitted",
] as const;

/** Terminal / closed statuses mapped to our `expired` state (never an attempt). */
export const DIDIT_EXPIRED_STATUSES = ["Expired", "Kyc Expired", "Abandoned"] as const;

/** Statuses meaning "opened but nothing submitted yet" — the user can continue. */
export const DIDIT_UNFINISHED_STATUSES = ["Not Started", "In Progress", "Awaiting User"] as const;

type DiditSessionResponse = {
  session_id: string;
  status: string;
  /** v3 returns the hosted page as `session_url`; `url` kept as a fallback. */
  session_url?: string | null;
  url?: string | null;
  vendor_data?: string | null;
  user_uuid?: string | null;
  vendor_user_id?: string | null;
};


type DiditDecisionResponse = {
  status: string;
  /** Hosted verification page for an open session (v3 field name). */
  session_url?: string | null;
  url?: string | null;
  expires_at?: string | null;
  user_uuid?: string | null;
  vendor_user_id?: string | null;
  // Decline reasons vary by feature graph; we scan known fields defensively.
  decline_reason?: string | null;
  reason?: string | null;
  id_verifications?: Array<{ status?: string; decline_reason?: string; reason?: string }> | null;
  liveness_checks?: Array<{ status?: string; decline_reason?: string; reason?: string }> | null;
  face_matches?: Array<{ status?: string; decline_reason?: string; reason?: string }> | null;
};


function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing Didit configuration: ${name}`);
  return value;
}

export function diditEnvironment(): string {
  return process.env["DIDIT_ENVIRONMENT"] ?? "live";
}

async function diditFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const apiKey = requireEnv("DIDIT_API_KEY");
  const response = await fetch(`${DIDIT_BASE}${path}`, {
    ...init,
    headers: {
      "x-api-key": apiKey,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`[didit] ${init?.method ?? "GET"} ${path} -> ${response.status}: ${body.slice(0, 500)}`);
    throw new Error(`Didit request failed (${response.status})`);
  }
  // Some endpoints return 204/empty bodies.
  const text = await response.text();
  return (text ? JSON.parse(text) : {}) as T;
}

/**
 * Creates (or reuses) a verification session. Didit itself is idempotent for
 * the same (workflow_id, vendor_data) pair while a session is still open, so
 * this is safe to call again for a user who abandoned an earlier attempt.
 */
export async function createVerificationSession(params: {
  vendorData: string;
  callback: string;
  language?: string;
}): Promise<DiditSessionResponse> {
  const workflowId = requireEnv("DIDIT_WORKFLOW_ID");
  return diditFetch<DiditSessionResponse>("/session/", {
    method: "POST",
    body: JSON.stringify({
      workflow_id: workflowId,
      vendor_data: params.vendorData,
      callback: params.callback,
      ...(params.language ? { language: params.language } : {}),
    }),
  });
}

/** Full decision report for a session; also used to check whether it is still open. */
export async function getSessionDecision(sessionId: string): Promise<DiditDecisionResponse> {
  return diditFetch<DiditDecisionResponse>(`/session/${sessionId}/decision/`);
}

/** True while the user can still open / continue this session. */
export function isDiditStatusOpen(status: string): boolean {
  return (DIDIT_OPEN_STATUSES as readonly string[]).includes(status);
}

/** Expired / abandoned — the user may start over, and it never counts as an attempt. */
export function isDiditStatusExpired(status: string): boolean {
  return (DIDIT_EXPIRED_STATUSES as readonly string[]).includes(status);
}

/** Hosted verification page for a session, whichever field Didit used. */
export function diditHostedUrl(
  source: { session_url?: string | null; url?: string | null },
): string | null {
  return source.session_url ?? source.url ?? null;
}

/** Past its own expiry timestamp — treat as expired even if the status lags. */
export function isDecisionPastExpiry(decision: { expires_at?: string | null }): boolean {
  if (!decision.expires_at) return false;
  const expiry = Date.parse(decision.expires_at);
  return Number.isFinite(expiry) && expiry < Date.now();
}

/**
 * Open session that the user started but never submitted, so the UI can say
 * "finish your verification" instead of "checking your verification".
 */
export function isDiditStatusUnfinished(status: string): boolean {
  return (DIDIT_UNFINISHED_STATUSES as readonly string[]).includes(status);
}


/** Scans a decision report for a face-blocklist decline. */
export function decisionIndicatesFaceBlocklist(decision: DiditDecisionResponse): boolean {
  const haystack = [
    decision.decline_reason,
    decision.reason,
    ...(decision.id_verifications ?? []),
    ...(decision.liveness_checks ?? []),
    ...(decision.face_matches ?? []),
  ]
    .filter(Boolean)
    .map((v) => JSON.stringify(v))
    .join(" ");
  return /FACE_IN_BLOCKLIST|blocked_face/i.test(haystack);
}

// ---------------------------------------------------------------------------
// Blocklist (Management API). System blocklists exist per entry type; we cache
// the face blocklist UUID for the process lifetime.

let faceBlocklistUuid: string | null | undefined;

export async function getFaceBlocklistUuid(): Promise<string> {
  if (faceBlocklistUuid) return faceBlocklistUuid;
  const lists = await diditFetch<Array<{ id: string; list_type: string; entry_type: string }>>(
    "/lists/?list_type=blocklist&entry_type=face",
  );
  const face = lists.find((l) => l.list_type === "blocklist" && l.entry_type === "face");
  if (!face) throw new Error("Didit face blocklist not found");
  faceBlocklistUuid = face.id;
  return face.id;
}

/**
 * Blocklists the face from a finished verification session and returns the
 * entry UUID so the ban row can remove it again when a 1-year ban expires.
 */
export async function addSessionFaceToBlocklist(sessionId: string): Promise<string> {
  const listUuid = await getFaceBlocklistUuid();
  const entry = await diditFetch<{ id: string }>(`/lists/${listUuid}/entries/`, {
    method: "POST",
    body: JSON.stringify({ reference_session_id: sessionId }),
  });
  return entry.id;
}

/** Removes a blocklist entry (unblocks the face), e.g. when a 1-year ban expires. */
export async function removeBlocklistEntry(listUuid: string, entryId: string): Promise<void> {
  await diditFetch<void>(`/lists/${listUuid}/entries/${entryId}/`, { method: "DELETE" });
}
