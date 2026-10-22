export const REDDIT_PIXEL_ID = "a2_jkmza77cflnd";

type Rdt = ((...args: unknown[]) => void) | undefined;

function rdt(): Rdt {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { rdt?: (...args: unknown[]) => void }).rdt;
}

export function trackRedditPageVisit() {
  rdt()?.("track", "PageVisit");
}

/**
 * Fires the Reddit "SignUp" conversion once per newly created account.
 * Guarded by localStorage so it never fires twice for the same user.
 */
export function trackRedditSignUp(userId: string) {
  if (typeof window === "undefined" || !userId) return;
  const key = `rdt_signup_fired:${userId}`;
  try {
    if (window.localStorage.getItem(key)) return;
    window.localStorage.setItem(key, "1");
  } catch {
    /* storage unavailable — still fire once for this page session */
  }
  rdt()?.("track", "SignUp");
}

/** A user is "new" when the account was created moments ago. */
export function isNewlyCreatedUser(createdAt?: string | null, lastSignInAt?: string | null) {
  if (!createdAt) return false;
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) return false;
  if (Date.now() - created > 5 * 60 * 1000) return false;
  if (lastSignInAt) {
    const last = new Date(lastSignInAt).getTime();
    // Returning users sign in well after their account was created.
    if (!Number.isNaN(last) && last - created > 60 * 1000) return false;
  }
  return true;
}
