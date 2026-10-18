import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Daily scheduled job: lifts 1-year identity bans that have lapsed, removes
 * their Didit blocklist entries and restores upload access.
 */
export const Route = createFileRoute("/api/public/sweep-identity-bans")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = await authenticateCronRequest(request);
        if (unauthorized) return unauthorized;

        const { expireDueIdentityBans } = await import("@/lib/verification.server");
        try {
          const result = await expireDueIdentityBans();
          return Response.json(result);
        } catch (error) {
          console.error("[sweep-identity-bans]", error);
          return new Response("Sweep failed", { status: 500 });
        }
      },
    },
  },
});
