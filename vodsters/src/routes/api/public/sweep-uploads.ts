import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Scheduled cleanup: aborts stale multipart uploads left in the private R2
 * originals bucket after a tab closes or a resumable session expires.
 */
export const Route = createFileRoute("/api/public/sweep-uploads")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = await authenticateCronRequest(request);
        if (unauthorized) return unauthorized;

        const { sweepStaleR2MultipartUploads } = await import("@/lib/r2-upload.server");
        try {
          const result = await sweepStaleR2MultipartUploads(24);
          return Response.json(result);
        } catch (error) {
          console.error("[sweep-uploads]", error);
          return new Response("Sweep failed", { status: 500 });
        }
      },
    },
  },
});
