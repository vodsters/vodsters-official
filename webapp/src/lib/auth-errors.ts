export const BANNED_MESSAGE =
  "Your account has been suspended and you can no longer access Vodsters.";

export const GENERIC_SIGNIN_MESSAGE = "Google sign-in didn't complete. Please try again.";

/** Detects Supabase/broker errors caused by a banned (suspended) account. */
export function isBannedError(error: unknown): boolean {
  if (!error) return false;
  const parts: string[] = [];
  if (typeof error === "string") parts.push(error);
  else if (typeof error === "object") {
    const record = error as Record<string, unknown>;
    for (const key of ["message", "error", "error_description", "code", "error_code", "name"]) {
      const value = record[key];
      if (typeof value === "string") parts.push(value);
    }
  }
  const text = parts.join(" ").toLowerCase();
  return (
    text.includes("user_banned") ||
    text.includes("user is banned") ||
    text.includes("banned") ||
    text.includes("suspended")
  );
}

/** Reads an auth error returned via URL query/hash after an OAuth redirect. */
export function readAuthRedirectError(url: string): string | null {
  const parsed = new URL(url);
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ""));
  const code = parsed.searchParams.get("error_code") ?? hash.get("error_code");
  const description =
    parsed.searchParams.get("error_description") ?? hash.get("error_description");
  const error = parsed.searchParams.get("error") ?? hash.get("error");
  if (!code && !description && !error) return null;
  return isBannedError({ code, error_description: description, error })
    ? BANNED_MESSAGE
    : GENERIC_SIGNIN_MESSAGE;
}
