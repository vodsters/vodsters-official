import { supabase } from "@/integrations/supabase/client";
import { getMyBanStatus } from "@/lib/ban.functions";
import { BANNED_MESSAGE } from "@/lib/auth-errors";

/**
 * Checks the signed-in user's suspension status on the server and, when banned,
 * signs them out immediately. Returns true when the account is suspended.
 */
export async function enforceBanCheck(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return false;
    const result = await getMyBanStatus();
    if (!result.banned) return false;
    await supabase.auth.signOut({ scope: "local" });
    return true;
  } catch {
    return false;
  }
}

export { BANNED_MESSAGE };
