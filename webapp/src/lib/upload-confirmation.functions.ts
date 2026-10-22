import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { UPLOAD_CONFIRMATION_VERSION } from "./kyc-config";

/** Records that the user confirmed they're 18+ and their videos aren't AI-generated. */
export const acceptUploadConfirmation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true }> => {
    const { error } = await context.supabase
      .from("upload_confirmations")
      .upsert(
        { user_id: context.userId, text_version: UPLOAD_CONFIRMATION_VERSION },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
