import type { R2UploadSession } from "./r2-upload-client";

const STORAGE_KEY = "vodsters.r2-upload-session.v1";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type StoredR2UploadSession = R2UploadSession & {
  fingerprint: string;
  fileName: string;
  createdAt: number;
};

export function r2FileFingerprint(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function peekR2UploadSession(): StoredR2UploadSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as StoredR2UploadSession;
    if (
      !session?.sessionToken || !session.objectKey || !session.fingerprint ||
      !Number.isInteger(session.partSizeBytes) || !Number.isInteger(session.partCount) ||
      !Number.isFinite(session.createdAt)
    ) return null;
    if (Date.now() - session.createdAt > MAX_AGE_MS) {
      clearR2UploadSession();
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function loadR2UploadSession(file: File): StoredR2UploadSession | null {
  const session = peekR2UploadSession();
  return session?.fingerprint === r2FileFingerprint(file) ? session : null;
}

export function saveR2UploadSession(session: R2UploadSession, file: File): void {
  if (typeof window === "undefined") return;
  try {
    const stored: StoredR2UploadSession = {
      ...session,
      fingerprint: r2FileFingerprint(file),
      fileName: file.name,
      createdAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    /* local persistence is best effort */
  }
}

export function clearR2UploadSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
