import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/channel-images/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat;
        if (!path || path.includes("..")) {
          return new Response("Not found", { status: 404 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Only serve files a channel actually publishes as its avatar or
        // banner. Without this, the service-role download bypasses the
        // bucket's owner-only storage policies for any guessed path.
        const url = `/api/public/channel-images/${path}`;
        const { data: owner, error: ownerError } = await supabaseAdmin
          .from("channel_profiles")
          .select("user_id")
          .or(`avatar_url.eq.${url},banner_url.eq.${url}`)
          .limit(1)
          .maybeSingle();

        if (ownerError) {
          return new Response("Not found", { status: 404 });
        }

        if (!owner) {
          return new Response("Not found", { status: 404 });
        }

        const { data, error } = await supabaseAdmin.storage
          .from("channel-images")
          .download(path);
        if (error) {
          return new Response("Not found", { status: 404 });
        }
        if (!data) {
          return new Response("Not found", { status: 404 });
        }


        return new Response(await data.arrayBuffer(), {
          headers: {
            "Content-Type": data.type || "image/jpeg",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      },
    },
  },
});
