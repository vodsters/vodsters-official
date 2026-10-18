/**
 * Remembers the Cloudflare resumable-upload session for a file so a retry
 * continues the SAME upload instead of creating a second "pending upload"
 * video. Stored in localStorage, keyed by a fingerprint of the chosen file.
 */
const KEY = "vodsters.upload-session.v1";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type StoredUploadSession = {
  fingerprint: string;
  uid: string;
  uploadUrl: string;
  createdAt: number;
  /** Shown in the recovery notice so the uploader knows which file to re-pick. */
  fileName?: string;
};

/** Identifies a locally chosen file well enough to match a stored session. */
export function fileFingerprint(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

/** Reads the saved session without a file — used for the recovery notice. */
export function peekUploadSession(): StoredUploadSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredUploadSession;
    if (!parsed?.uid || !parsed?.uploadUrl || !parsed?.fingerprint) return null;
    if (Date.now() - parsed.createdAt > MAX_AGE_MS) {
      window.localStorage.removeItem(KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function loadUploadSession(file: File): StoredUploadSession | null {
  const parsed = peekUploadSession();
  if (!parsed) return null;
  return parsed.fingerprint === fileFingerprint(file) ? parsed : null;
}


export function saveUploadSession(session: Omit<StoredUploadSession, "createdAt">): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...session, createdAt: Date.now() }));
  } catch {
    /* storage full or blocked — resuming is best effort */
  }
}

export function clearUploadSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Status codes that mean the session is gone for good — retrying is pointless. */
const PERMANENT_STATUSES = new Set([400, 401, 403, 404, 409, 410, 412, 413, 415, 416, 422, 460]);

export function isPermanentUploadFailure(error: unknown): boolean {
  const response = (error as { originalResponse?: { getStatus?: () => number } } | null)
    ?.originalResponse;
  const status = typeof response?.getStatus === "function" ? response.getStatus() : 0;
  if (PERMANENT_STATUSES.has(status)) return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /\b(40[013489]|41[023568]|422|460)\b/.test(message);
}

/**
 * Smaller chunks on phones and slow links: a dropped chunk only costs that
 * chunk. Cloudflare requires a multiple of 256 KiB.
 */
export function pickChunkSize(): number {
  const MB = 1024 * 1024;
  if (typeof window === "undefined") return 50 * MB;
  const connection = (
    navigator as unknown as { connection?: { effectiveType?: string; saveData?: boolean } }
  ).connection;
  const slow = /2g|3g/i.test(connection?.effectiveType ?? "") || connection?.saveData === true;
  const smallScreen = window.matchMedia?.("(max-width: 768px)")?.matches ?? false;
  if (slow) return 5 * MB;
  if (smallScreen) return 10 * MB;
  return 50 * MB;
}
