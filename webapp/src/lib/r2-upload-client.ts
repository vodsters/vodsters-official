export type R2UploadSession = {
  sessionToken: string;
  objectKey: string;
  partSizeBytes: number;
  partCount: number;
};

export type R2UploadedPart = { partNumber: number; etag: string; size: number };

export type R2UploadActions = {
  listParts: (token: string) => Promise<{ parts: R2UploadedPart[] }>;
  signParts: (token: string, partNumbers: number[]) => Promise<{ partNumber: number; url: string }[]>;
  complete: (token: string, parts: { partNumber: number; etag: string }[]) => Promise<{ objectKey: string; size: number }>;
};

const MAX_PARALLEL_PARTS = 3;
const MAX_SIGNED_PARTS_PER_REQUEST = 100;
const MAX_RETRIES = 5;

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Upload cancelled", "AbortError"));
    }, { once: true });
  });
}

function putPart(
  url: string,
  body: Blob,
  partNumber: number,
  signal: AbortSignal | undefined,
  onProgress: (sent: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onerror = () => {
      console.error("[r2-upload] part request failed at the browser network/CORS layer", {
        partNumber,
        partBytes: body.size,
        xhrStatus: xhr.status,
      });
      reject(new Error("Network error while uploading a part."));
    };
    xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        console.error("[r2-upload] R2 rejected an upload part", {
          partNumber,
          partBytes: body.size,
          status: xhr.status,
        });
        reject(Object.assign(new Error(`R2 part upload failed (${xhr.status}).`), { status: xhr.status }));
        return;
      }
      const etag = xhr.getResponseHeader("ETag");
      if (!etag) {
        console.error("[r2-upload] uploaded part response did not expose ETag", { partNumber, status: xhr.status });
        reject(new Error("R2 did not expose the part ETag. Check the R2 bucket CORS ExposeHeaders setting includes ETag."));
        return;
      }
      console.info("[r2-upload] part uploaded", { partNumber, partBytes: body.size, status: xhr.status });
      resolve(etag);
    };
    const abort = () => xhr.abort();
    signal?.addEventListener("abort", abort, { once: true });
    xhr.onloadend = () => signal?.removeEventListener("abort", abort);
    if (signal?.aborted) {
      xhr.abort();
      return;
    }
    xhr.send(body);
  });
}

/** Uploads a file to an R2 multipart session directly from the browser. */
export async function uploadR2MultipartFile(
  file: File,
  session: R2UploadSession,
  actions: R2UploadActions,
  onProgress: (bytesSent: number, bytesTotal: number) => void,
  signal?: AbortSignal,
): Promise<{ objectKey: string; size: number }> {
  console.info("[r2-upload] multipart transfer started", {
    fileSizeBytes: file.size,
    partSizeBytes: session.partSizeBytes,
    totalParts: session.partCount,
  });
  const listed = await actions.listParts(session.sessionToken);
  console.info("[r2-upload] found existing multipart parts", { uploadedParts: listed.parts.length });
  const uploaded = new Map<number, R2UploadedPart>(listed.parts.map((part) => [part.partNumber, part]));
  const activeBytes = new Map<number, number>();
  const partNumbers = Array.from({ length: session.partCount }, (_, index) => index + 1);
  const pending = partNumbers.filter((partNumber) => !uploaded.has(partNumber));
  let nextIndex = 0;
  let signCursor = 0;
  const signedUrls = new Map<number, string>();
  let signBatchPromise: Promise<void> | null = null;
  let signedError: unknown = null;

  const reportProgress = () => {
    const done = [...uploaded.values()].reduce((sum, part) => sum + part.size, 0);
    const active = [...activeBytes.values()].reduce((sum, bytes) => sum + bytes, 0);
    onProgress(Math.min(file.size, done + active), file.size);
  };
  reportProgress();

  const refillSignedUrls = async (onePart?: number) => {
    if (onePart !== undefined) {
      const [signed] = await actions.signParts(session.sessionToken, [onePart]);
      if (!signed) throw new Error("Could not create an R2 upload URL.");
      signedUrls.set(onePart, signed.url);
      return;
    }
    if (signBatchPromise) return signBatchPromise;
    const batch = pending.slice(signCursor, signCursor + MAX_SIGNED_PARTS_PER_REQUEST);
    signCursor += batch.length;
    if (batch.length === 0) return;
    console.info("[r2-upload] requesting signed part URLs", { partCount: batch.length });
    signBatchPromise = actions.signParts(session.sessionToken, batch)
      .then((urls) => {
        for (const item of urls) signedUrls.set(item.partNumber, item.url);
        console.info("[r2-upload] received signed part URLs", { requested: batch.length, received: urls.length });
      })
      .catch((error: unknown) => { signedError = error; })
      .finally(() => { signBatchPromise = null; });
    await signBatchPromise;
    if (signedError) throw signedError;
  };

  const takeUrl = async (partNumber: number) => {
    while (!signedUrls.has(partNumber)) {
      await refillSignedUrls();
      if (!signedUrls.has(partNumber) && !signBatchPromise && signCursor >= pending.length) {
        throw new Error("Could not create an R2 upload URL for a part.");
      }
    }
    const url = signedUrls.get(partNumber)!;
    signedUrls.delete(partNumber);
    return url;
  };

  const uploadOne = async (partNumber: number) => {
    const start = (partNumber - 1) * session.partSizeBytes;
    const end = Math.min(file.size, start + session.partSizeBytes);
    const body = file.slice(start, end);
    activeBytes.set(partNumber, 0);
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      if (signal?.aborted) throw new DOMException("Upload cancelled", "AbortError");
      const url = await takeUrl(partNumber);
      try {
        console.info("[r2-upload] uploading part", { partNumber, attempt: attempt + 1, partBytes: body.size });
        const etag = await putPart(url, body, partNumber, signal, (sent) => {
          activeBytes.set(partNumber, sent);
          reportProgress();
        });
        uploaded.set(partNumber, { partNumber, etag, size: body.size });
        activeBytes.delete(partNumber);
        reportProgress();
        return;
      } catch (error) {
        activeBytes.set(partNumber, 0);
        reportProgress();
        if (signal?.aborted) throw error;
        const status = (error as { status?: number } | null)?.status;
        console.warn("[r2-upload] part attempt failed", {
          partNumber,
          attempt: attempt + 1,
          status: status ?? 0,
          error: error instanceof Error ? error.message : String(error),
        });
        if (status === 403) await refillSignedUrls(partNumber);
        else if (status !== undefined && status >= 400 && status < 500) throw error;
        else if (attempt + 1 < MAX_RETRIES) await wait(Math.min(30_000, 1_000 * 2 ** attempt), signal);
        else throw error;
      }
    }
  };

  const worker = async () => {
    while (true) {
      if (signal?.aborted) throw new DOMException("Upload cancelled", "AbortError");
      const index = nextIndex++;
      const partNumber = pending[index];
      if (!partNumber) return;
      await uploadOne(partNumber);
    }
  };

  await Promise.all(Array.from(
    { length: Math.min(MAX_PARALLEL_PARTS, pending.length) },
    () => worker(),
  ));
  reportProgress();
  console.info("[r2-upload] all parts uploaded; requesting completion", { partCount: uploaded.size });
  return actions.complete(session.sessionToken, [...uploaded.values()]
    .sort((a, b) => a.partNumber - b.partNumber)
    .map(({ partNumber, etag }) => ({ partNumber, etag })));
}
