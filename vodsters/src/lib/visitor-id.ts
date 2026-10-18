const KEY = "vodsters_visitor_id";

/** Stable anonymous id for logged-out visitors, stored in the browser. */
export function getVisitorId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(KEY);
    if (existing && existing.length >= 8) return existing;
    const fresh =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `v-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(KEY, fresh);
    return fresh;
  } catch {
    return null;
  }
}
