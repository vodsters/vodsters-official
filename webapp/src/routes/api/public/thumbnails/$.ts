import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/thumbnails/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat;
        if (!path || path.includes("..")) {
          return new Response("Not found", { status: 404 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Only serve files that a video actually uses as its cover or share
        // image. Without this, the service-role download bypasses the bucket's
        // owner-only storage policies for any guessed path.
        const url = `/api/public/thumbnails/${path}`;
        const { data: owner } = await supabaseAdmin
          .from("podcasts")
          .select("id")
          .or(`thumbnail_url.eq.${url},og_image_url.eq.${url}`)
          .limit(1)
          .maybeSingle();

        if (!owner) {
          return new Response("Not found", { status: 404 });
        }

        const { data, error } = await supabaseAdmin.storage.from("thumbnails").download(path);
        console.log("My path", path, data)
        if (error || !data) {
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
