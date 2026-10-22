import { createFileRoute } from "@tanstack/react-router";
import type { DiditOutcome } from "@/lib/verification.server";

/**
 * Didit verification webhook. This is the ONLY source of truth for a final
 * verification status — the browser redirect never sets one.
 *
 * Security: HMAC-SHA256 over the request body using DIDIT_WEBHOOK_SECRET
 * (Web Crypto only, no Node crypto), a 5 minute timestamp window, and an
 * idempotency ledger because Didit retries roughly 1 and 4 minutes later.
 */

const TIMESTAMP_WINDOW_SECONDS = 300;

/** Recursively sorts object keys and shortens whole-number floats (1.0 -> 1). */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) out[key] = canonicalize(source[key]);
    return out;
  }
  if (typeof value === "number" && Number.isInteger(value)) return Number(value.toFixed(0));
  return value;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Constant-time string comparison. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Maps a Didit status/decision payload onto our state machine. */
function mapOutcome(payload: Record<string, unknown>): DiditOutcome | null {
  const status = String(payload["status"] ?? "").toLowerCase();
  const blob = JSON.stringify(payload);
  const blocklisted = /FACE_IN_BLOCKLIST|blocked_face/i.test(blob);
  const reason =
    (typeof payload["decline_reason"] === "string" ? payload["decline_reason"] : null) ??
    (blocklisted ? "FACE_IN_BLOCKLIST" : null);

  if (status === "approved") {
    const userUuid = typeof payload["user_uuid"] === "string" ? payload["user_uuid"] : null;
    return { kind: "approved", userUuid };
  }
  if (status === "declined") return { kind: "declined", blocklisted, reason };
  if (status === "in review" || status === "in_review") return { kind: "in_review" };
  if (status === "expired" || status === "kyc expired" || status === "abandoned") {
    return { kind: "expired" };
  }
  // Not Started / In Progress / Awaiting User etc: nothing final to record.
  return null;
}

export const Route = createFileRoute("/api/public/didit-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["DIDIT_WEBHOOK_SECRET"];
        const environment = process.env["DIDIT_ENVIRONMENT"] ?? "live";
        if (!secret) {
          console.error("[didit-webhook] DIDIT_WEBHOOK_SECRET is not configured");
          return new Response("Not configured", { status: 500 });
        }

        const raw = await request.text();
        const signature = request.headers.get("x-signature-v2") ?? "";
        const timestamp = request.headers.get("x-timestamp") ?? "";

        if (!signature) return new Response("Missing signature", { status: 401 });

        const ts = Number(timestamp);
        if (!Number.isFinite(ts)) return new Response("Missing timestamp", { status: 401 });
        const age = Math.abs(Math.floor(Date.now() / 1000) - ts);
        if (age > TIMESTAMP_WINDOW_SECONDS) {
          return new Response("Stale timestamp", { status: 401 });
        }

        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }

        // Accept either the raw body or the canonicalized body: both require
        // the shared secret, and Didit's canonical form is the documented one.
        const canonical = JSON.stringify(canonicalize(payload));
        const expectedRaw = await hmacHex(secret, raw);
        const expectedCanonical = await hmacHex(secret, canonical);
        const provided = signature.trim().toLowerCase();
        if (!safeEqual(provided, expectedRaw) && !safeEqual(provided, expectedCanonical)) {
          console.warn("[didit-webhook] signature mismatch");
          return new Response("Invalid signature", { status: 401 });
        }

        const payloadEnvironment = typeof payload["environment"] === "string" ? payload["environment"] : null;
        if (payloadEnvironment && payloadEnvironment !== environment) {
          // Not our environment: acknowledge so Didit stops retrying.
          return Response.json({ ignored: "environment" });
        }

        const sessionId = typeof payload["session_id"] === "string" ? payload["session_id"] : null;
        const status = typeof payload["status"] === "string" ? payload["status"] : null;
        const vendorData = typeof payload["vendor_data"] === "string" ? payload["vendor_data"] : null;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Idempotency: one ledger row per (session, status, timestamp).
        const eventKey = `${sessionId ?? "unknown"}:${status ?? "unknown"}:${timestamp}`;
        const { error: ledgerError } = await supabaseAdmin
          .from("didit_webhook_events")
          .insert({
            event_key: eventKey,
            session_id: sessionId,
            status,
            environment: payloadEnvironment ?? environment,
          });
        if (ledgerError) {
          // Unique violation means we already handled this delivery.
          if (ledgerError.code === "23505") return Response.json({ duplicate: true });
          console.error("[didit-webhook] ledger insert failed", ledgerError);
          return new Response("Ledger error", { status: 500 });
        }

        // Ban expiry runs in its own daily scheduled job
        // (/api/public/sweep-identity-bans), not here.


        const outcome = mapOutcome(payload);
        if (!outcome) return Response.json({ ok: true, applied: false });

        // vendor_data carries our user id; fall back to the stored session id.
        let userId = vendorData;
        if (!userId && sessionId) {
          const { data } = await supabaseAdmin
            .from("creator_verification")
            .select("user_id")
            .eq("didit_session_id", sessionId)
            .maybeSingle();
          userId = data?.user_id ?? null;
        }
        if (!userId) {
          console.warn("[didit-webhook] no user for session", sessionId);
          return Response.json({ ok: true, applied: false });
        }

        try {
          const { applyDecision } = await import("@/lib/verification.server");
          const nextStatus = await applyDecision(userId, outcome, sessionId);
          return Response.json({ ok: true, status: nextStatus });
        } catch (error) {
          console.error("[didit-webhook] apply failed", error);
          return new Response("Apply failed", { status: 500 });
        }
      },
    },
  },
});
