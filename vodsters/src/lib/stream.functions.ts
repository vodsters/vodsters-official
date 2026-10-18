import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const createUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        fileName: z.string().min(1).max(300),
        fileSize: z.number().int().positive().max(30 * 1024 * 1024 * 1024),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // Server-side verification gate: the upload slot is never created for an
    // unverified, banned or exempt-lacking account, even if the dialog is bypassed.
    const { assertUploadAllowed } = await import("./verification.server");
    await assertUploadAllowed(context.userId);

    const { createResumableUpload } = await import("./cloudflare-stream.server");
    return createResumableUpload({
      userId: context.userId,
      fileName: data.fileName,
      fileSize: data.fileSize,
      maxDurationSeconds: 21600,
    });
  });

export const getVideoStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ uid: z.string().min(1).max(100) }).parse(input))
  .handler(async ({ data }) => {
    const { getVideoDetails } = await import("./cloudflare-stream.server");
    return getVideoDetails(data.uid);
  });

/** Cancels an abandoned upload: removes the incomplete video from Cloudflare Stream. */
export const cancelUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ uid: z.string().min(1).max(100) }).parse(input))
  .handler(async ({ data, context }) => {
    const { deleteVideoIfOwner } = await import("./cloudflare-stream.server");
    return deleteVideoIfOwner(data.uid, context.userId);
  });
