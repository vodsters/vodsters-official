import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Returns whether the currently authenticated user is banned (suspended). */
export const getMyBanStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("banned_users")
      .select("user_id")
      .eq("user_id", context.userId)
      .maybeSingle();
    return { banned: Boolean(data) };
  });
