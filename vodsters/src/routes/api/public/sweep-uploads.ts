import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Scheduled cleanup: removes Cloudflare Stream videos that never finished
 * uploading, so abandoned attempts cannot pile up as "Pending Upload".
 */
export const Route = createFileRoute("/api/public/sweep-uploads")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = await authenticateCronRequest(request);
        if (unauthorized) return unauthorized;

        const { sweepStalePendingUploads } = await import("@/lib/cloudflare-stream.server");
        try {
          const result = await sweepStalePendingUploads(12);
          return Response.json(result);
        } catch (error) {
          console.error("[sweep-uploads]", error);
          return new Response("Sweep failed", { status: 500 });
        }
      },
    },
  },
});
