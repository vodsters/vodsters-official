const CF_API = "https://api.cloudflare.com/client/v4";

function credentials() {
  const accountId = process.env["CLOUDFLARE_ACCOUNT_ID"];
  const token = process.env["CLOUDFLARE_STREAM_API_TOKEN"];
  if (!accountId || !token) {
    throw new Error(
      "Cloudflare Stream is not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_STREAM_API_TOKEN.",
    );
  }
  return { accountId, token };
}

type CfResponse<T> = {
  success: boolean;
  errors?: { code: number; message: string }[];
  result: T;
};

/** Thrown when the video no longer exists on Cloudflare Stream (deleted/expired). */
export class VideoNotFoundError extends Error {
  readonly notFound = true;
  constructor(uid: string) {
    super(`Cloudflare Stream video not found: ${uid}`);
    this.name = "VideoNotFoundError";
  }
}

async function cfFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const { accountId, token } = credentials();
  const res = await fetch(`${CF_API}/accounts/${accountId}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = (await res.json()) as CfResponse<T>;
  if (!res.ok || !body.success) {
    const message = body.errors?.map((e) => e.message).join(", ") ?? `HTTP ${res.status}`;
    // A missing video is an expected outcome (deleted or swept), not a fault to
    // log on every poll — the caller marks the row as failed and stops asking.
    if (res.status === 404 || /not\s*found/i.test(message)) {
      throw new VideoNotFoundError(path);
    }
    console.error("[cloudflare-stream]", path, message);
    throw new Error(`Cloudflare Stream error: ${message}`);
  }
  return body.result;
}

export function subdomainFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = /https:\/\/(customer-[a-z0-9]+)\.cloudflarestream\.com/i.exec(url);
  return match?.[1] ?? null;
}

export async function createDirectUpload(params: {
  userId: string;
  fileName: string;
  maxDurationSeconds: number;
}) {
  const result = await cfFetch<{ uploadURL: string; uid: string }>("/stream/direct_upload", {
    method: "POST",
    body: JSON.stringify({
      maxDurationSeconds: params.maxDurationSeconds,
      creator: params.userId,
      requireSignedURLs: false,
      meta: { name: params.fileName, uploader: params.userId },
    }),
  });
  return { uploadUrl: result.uploadURL, uid: result.uid };
}

function b64(value: string) {
  return Buffer.from(value, "utf8").toString("base64");
}

/**
 * Creates a resumable (tus) upload session. The browser then sends the file in
 * chunks to the returned URL, which survives network drops, screen locks and
 * files far larger than the 200MB single-request direct-upload ceiling.
 */
export async function createResumableUpload(params: {
  userId: string;
  fileName: string;
  fileSize: number;
  maxDurationSeconds: number;
}) {
  const { accountId, token } = credentials();
  // NOTE: do NOT send `requiresignedurls` here. In Cloudflare's tus API it is a
  // valueless boolean flag — including it (even as "false") turns signed-URL
  // playback ON, which makes every player request return 401.
  const metadata = [
    `name ${b64(params.fileName)}`,
    `maxdurationseconds ${b64(String(params.maxDurationSeconds))}`,
    `uploader ${b64(params.userId)}`,
  ].join(",");

  const res = await fetch(`${CF_API}/accounts/${accountId}/stream?direct_user=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Tus-Resumable": "1.0.0",
      "Upload-Length": String(params.fileSize),
      "Upload-Creator": params.userId,
      "Upload-Metadata": metadata,
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("[cloudflare-stream] tus create failed", res.status, text);
    throw new Error(`Could not start the upload (${res.status})`);
  }

  const uploadUrl = res.headers.get("Location");
  const uid = res.headers.get("stream-media-id");
  if (!uploadUrl || !uid) throw new Error("Cloudflare did not return an upload location.");
  return { uploadUrl, uid };
}

export async function getVideoDetails(uid: string) {
  const result = await cfFetch<{
    uid: string;
    status?: { state?: string; pctComplete?: string };
    duration?: number;
    thumbnail?: string;
    preview?: string;
    readyToStream?: boolean;
    requireSignedURLs?: boolean;
  }>(`/stream/${uid}`);

  const state = result.status?.state ?? "queued";
  const pct = Number(result.status?.pctComplete);
  return {
    uid: result.uid,
    state,
    // Cloudflare reports encoding progress as a numeric string ("0".."100").
    pctComplete: Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : null,
    ready: Boolean(result.readyToStream) || state === "ready",
    durationSeconds: typeof result.duration === "number" ? result.duration : null,
    thumbnail: result.thumbnail ?? null,
    subdomain: subdomainFromUrl(result.preview ?? result.thumbnail ?? null),
    requireSignedURLs: Boolean(result.requireSignedURLs),
  };
}

/**
 * Makes a video publicly viewable. Safety net: a stray signed-URL flag makes the
 * player 401 for every visitor, so we clear it right after an upload is saved.
 */
export async function ensurePublicPlayback(uid: string) {
  try {
    await cfFetch<unknown>(`/stream/${uid}`, {
      method: "POST",
      body: JSON.stringify({ requireSignedURLs: false }),
    });
    return true;
  } catch (error) {
    console.error("[cloudflare-stream] could not clear signed-URL flag", uid, error);
    return false;
  }
}

export async function deleteVideo(uid: string) {
  const { accountId, token } = credentials();

  await fetch(`${CF_API}/accounts/${accountId}/stream/${uid}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

/** Deletes a Cloudflare Stream video only when it belongs to the given uploader. */
export async function deleteVideoIfOwner(uid: string, userId: string) {
  const { accountId, token } = credentials();
  const res = await fetch(`${CF_API}/accounts/${accountId}/stream/${uid}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return { deleted: false as const };
  const body = (await res.json()) as CfResponse<{ creator?: string; meta?: { uploader?: string } }>;
  if (!body.success) return { deleted: false as const };
  const owner = body.result?.creator ?? body.result?.meta?.uploader;
  if (owner !== userId) return { deleted: false as const };
  await deleteVideo(uid);
  return { deleted: true as const };
}

/**
 * Deletes Cloudflare Stream videos that are still waiting for bytes.
 *
 * Cloudflare's `modified` timestamp does NOT advance as chunks are received
 * (verified against a part-sent upload), so staleness can only be judged from
 * creation time. 12 hours leaves a wide margin for a genuinely slow upload
 * while still clearing abandoned tabs the same day.
 */
export async function sweepStalePendingUploads(olderThanHours = 12) {
  const cutoff = Date.now() - olderThanHours * 60 * 60 * 1000;
  const before = new Date(cutoff).toISOString();

  // The list endpoint rejects a comma-separated status filter, so each pending
  // state is queried on its own.
  const videos: { uid: string; created?: string; status?: { state?: string } }[] = [];
  for (const state of ["pendingupload", "inprogress"]) {
    const page = await cfFetch<{ uid: string; created?: string; status?: { state?: string } }[]>(
      `/stream?status=${state}&end=${encodeURIComponent(before)}&limit=1000`,
    ).catch(() => []);
    videos.push(...page);
  }

  const stale = videos.filter((video) => {
    const state = video.status?.state ?? "";
    if (state !== "pendingupload" && state !== "inprogress") return false;
    if (!video.created) return false;
    return new Date(video.created).getTime() < cutoff;
  });

  for (const video of stale) {
    await deleteVideo(video.uid).catch(() => {
      /* best effort */
    });
  }

  return { scanned: videos.length, deleted: stale.length };
}

