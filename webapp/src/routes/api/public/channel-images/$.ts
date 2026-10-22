import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/channel-images/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat;
        console.info("[channel-images] GET handler reached", { path: path ?? null });
        if (!path || path.includes("..")) {
          console.warn("[channel-images] Rejected invalid path", { path: path ?? null });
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
          console.error("[channel-images] Profile URL lookup failed", {
            path,
            message: ownerError.message,
          });
          return new Response("Not found", { status: 404 });
        }

        if (!owner) {
          console.warn("[channel-images] No profile references this URL", { path });
          return new Response("Not found", { status: 404 });
        }else{
          console.warn("[channel-images]  profile references this URL", { path });
        }

        const { data, error } = await supabaseAdmin.storage
          .from("channel-images")
          .download(path);
        if (error) {
          console.error("[channel-images] Supabase storage download failed", {
            path,
            message: error.message,
            statusCode: error.statusCode,
          });
          return new Response("Not found", { status: 404 });
        }
        if (!data) {
          console.error("[channel-images] Supabase returned no image data", { path });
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
