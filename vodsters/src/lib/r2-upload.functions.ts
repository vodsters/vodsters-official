import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const sessionSchema = z.object({ token: z.string().min(20).max(4000) });

async function logR2UploadOperation<T>(
  operation: string,
  details: Record<string, string | number>,
  run: () => Promise<T>,
): Promise<T> {
  const startedAt = Date.now();
  console.info(`[r2-upload] ${operation} started`, details);
  try {
    const result = await run();
    console.info(`[r2-upload] ${operation} completed`, { ...details, durationMs: Date.now() - startedAt });
    return result;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    const causeDetails = cause && typeof cause === "object"
      ? cause as { name?: unknown; message?: unknown; code?: unknown }
      : null;
    console.error(`[r2-upload] ${operation} failed`, {
      ...details,
      durationMs: Date.now() - startedAt,
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : String(error),
      causeName: typeof causeDetails?.name === "string" ? causeDetails.name : undefined,
      causeCode: typeof causeDetails?.code === "string" ? causeDetails.code : undefined,
      causeMessage: typeof causeDetails?.message === "string" ? causeDetails.message : undefined,
    });
    throw error;
  }
}

export const createR2UploadSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    fileName: z.string().min(1).max(300),
    contentType: z.string().min(1).max(120),
    fileSize: z.number().int().positive().max(30 * 1024 * 1024 * 1024),
  }).parse(input))
  .handler(async ({ data, context }) => {
    return logR2UploadOperation("create multipart session", {
      fileSizeBytes: data.fileSize,
      contentType: data.contentType,
    }, async () => {
      const { assertUploadAllowed } = await import("./verification.server");
      await assertUploadAllowed(context.userId);
      const { createR2MultipartSession } = await import("./r2-upload.server");
      return createR2MultipartSession({
        userId: context.userId,
        fileName: data.fileName,
        contentType: data.contentType,
        size: data.fileSize,
      });
    });
  });

export const signR2UploadParts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    ...sessionSchema.shape,
    partNumbers: z.array(z.number().int().positive().max(10000)).min(1).max(100),
  }).parse(input))
  .handler(async ({ data, context }) => {
    return logR2UploadOperation("sign multipart parts", { requestedPartCount: data.partNumbers.length }, async () => {
      const { signR2MultipartParts } = await import("./r2-upload.server");
      return signR2MultipartParts({ ...data, userId: context.userId });
    });
  });

export const listR2UploadParts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => sessionSchema.parse(input))
  .handler(async ({ data, context }) => {
    return logR2UploadOperation("list multipart parts", {}, async () => {
      const { listR2MultipartParts } = await import("./r2-upload.server");
      return listR2MultipartParts({ ...data, userId: context.userId });
    });
  });

export const completeR2Upload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    ...sessionSchema.shape,
    parts: z.array(z.object({
      partNumber: z.number().int().positive().max(10000),
      etag: z.string().min(1).max(300),
    })).min(1).max(1000),
  }).parse(input))
  .handler(async ({ data, context }) => {
    return logR2UploadOperation("complete multipart upload", { partCount: data.parts.length }, async () => {
      const { completeR2MultipartUpload } = await import("./r2-upload.server");
      return completeR2MultipartUpload({ ...data, userId: context.userId });
    });
  });

export const abortR2Upload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => sessionSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { abortR2MultipartUpload } = await import("./r2-upload.server");
    return abortR2MultipartUpload({ ...data, userId: context.userId });
  });

export const verifyR2Original = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    objectKey: z.string().min(1).max(600),
    fileSize: z.number().int().positive().max(30 * 1024 * 1024 * 1024),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { verifyR2OriginalObject } = await import("./r2-upload.server");
    return verifyR2OriginalObject({
      userId: context.userId,
      objectKey: data.objectKey,
      expectedSize: data.fileSize,
    });
  });

export const deleteR2StoredObject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    objectKey: z.string().min(1).max(600),
    bucket: z.enum(["originals", "media"]),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { deleteR2Object } = await import("./r2-upload.server");
    await deleteR2Object({ ...data, userId: context.userId });
    return { ok: true };
  });
