import { supabase } from "@/integrations/supabase/client";

/**
 * Keeps the Supabase session alive across long-lived tabs, backgrounded PWAs and
 * flaky mobile networks.
 *
 * Why this exists: the client only auto-refreshes while the tab is awake. When a
 * device sleeps or goes offline, the scheduled refresh can fail once and the
 * access token then sits expired until the next interaction — which surfaces as
 * a surprise logout. Here we proactively refresh whenever the tab becomes
 * visible or the network comes back, and we retry transient failures instead of
 * treating them as "session gone".
 */

const REFRESH_MARGIN_SECONDS = 300; // refresh when less than 5 minutes of life left
const RETRY_DELAYS_MS = [1000, 4000, 10000];

let running = false;

async function refreshWithRetry(): Promise<void> {
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    const { error } = await supabase.auth.refreshSession();
    if (!error) return;

    // A genuinely rejected refresh token cannot be recovered by retrying.
    const message = `${error.message ?? ""}`.toLowerCase();
    if (message.includes("refresh token") || message.includes("invalid")) return;

    const delay = RETRY_DELAYS_MS[attempt];
    if (delay === undefined) return;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

async function ensureFreshSession(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session) return;

    const expiresAt = session.expires_at ?? 0;
    const secondsLeft = expiresAt - Math.floor(Date.now() / 1000);
    if (secondsLeft > REFRESH_MARGIN_SECONDS) return;

    await refreshWithRetry();
  } catch {
    // Never let a network hiccup escalate into a lost session.
  }
}

/** Starts the keeper. Returns a cleanup function. */
export function startSessionKeeper(): () => void {
  if (typeof window === "undefined" || running) return () => {};
  running = true;

  const onVisible = () => {
    if (document.visibilityState === "visible") void ensureFreshSession();
  };
  const onOnline = () => void ensureFreshSession();

  void ensureFreshSession();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onVisible);
  window.addEventListener("online", onOnline);
  const interval = window.setInterval(() => void ensureFreshSession(), 60_000);

  return () => {
    running = false;
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", onVisible);
    window.removeEventListener("online", onOnline);
    window.clearInterval(interval);
  };
}
