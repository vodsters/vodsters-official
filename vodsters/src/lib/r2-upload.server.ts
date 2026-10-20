import { AwsClient } from "aws4fetch";

const MAX_FILE_SIZE = 30 * 1024 * 1024 * 1024;
const PART_SIZE = 32 * 1024 * 1024;
const SIGNED_URL_TTL_SECONDS = 60 * 60;
const PLAYBACK_URL_TTL_SECONDS = 6 * 60 * 60;
const SESSION_TTL_SECONDS = 24 * 60 * 60;

type UploadSession = {
  userId: string;
  key: string;
  uploadId: string;
  size: number;
  expiresAt: number;
};

function config() {
  const accountId = process.env["R2_ACCOUNT_ID"] || process.env["CLOUDFLARE_ACCOUNT_ID"];
  const accessKeyId = process.env["R2_ACCESS_KEY_ID"];
  const secretAccessKey = process.env["R2_SECRET_ACCESS_KEY"];
  const bucket = process.env["R2_BUCKET_ORIGINALS"] || "vodsters-originals";
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "R2 uploads are not configured. Set CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.",
    );
  }
  return {
    bucket,
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    client: new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto", retries: 2 }),
    sessionSecret: secretAccessKey,
  };
}

function objectUrl(key: string, query?: URLSearchParams, bucketOverride?: string): string {
  const { endpoint, bucket: configuredBucket } = config();
  const bucket = bucketOverride ?? configuredBucket;
  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  const objectPath = key ? `/${encodedKey}` : "";
  const url = new URL(`${endpoint}/${encodeURIComponent(bucket)}${objectPath}`);
  if (query) url.search = query.toString();
  return url.toString();
}

function toBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function mac(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  let binary = "";
  for (const byte of new Uint8Array(signature)) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function issueSession(session: UploadSession): Promise<string> {
  const payload = toBase64Url(JSON.stringify(session));
  const { sessionSecret } = config();
  return `${payload}.${await mac(payload, sessionSecret)}`;
}

async function readSession(token: string, userId: string): Promise<UploadSession> {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) throw new Error("Invalid R2 upload session.");
  const { sessionSecret } = config();
  const expected = await mac(payload, sessionSecret);
  if (signature.length !== expected.length) throw new Error("Invalid R2 upload session.");
  let diff = 0;
  for (let i = 0; i < signature.length; i++) diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff !== 0) throw new Error("Invalid R2 upload session.");

  let session: UploadSession;
  try {
    session = JSON.parse(fromBase64Url(payload)) as UploadSession;
  } catch {
    throw new Error("Invalid R2 upload session.");
  }
  if (
    session.userId !== userId ||
    !session.key.startsWith(`${userId}/`) ||
    !session.uploadId ||
    !Number.isInteger(session.size) ||
    session.size <= 0 ||
    session.size > MAX_FILE_SIZE ||
    !Number.isFinite(session.expiresAt) ||
    Date.now() > session.expiresAt
  ) {
    throw new Error("R2 upload session expired or does not belong to this account.");
  }
  return session;
}

function readXmlTag(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml);
  return match?.[1]
    ?.replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">") ?? null;
}

/** ETags may be represented with or without surrounding quotes by HTTP/XML layers. */
function normalizeEtag(etag: string): string {
  const trimmed = etag.trim();
  return trimmed.startsWith('"') && trimmed.endsWith('"')
    ? trimmed.slice(1, -1)
    : trimmed;
}

function xmlEscape(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function assertSuccess(response: Response, action: string): void {
  if (!response.ok) throw new Error(`R2 ${action} failed (${response.status}).`);
}

/** Creates a temporary read URL for one original while its HLS output is pending. */
export async function signR2OriginalPlaybackUrl(objectKey: string): Promise<string> {
  if (!objectKey || objectKey.startsWith("/") || objectKey.split("/").includes("..")) {
    throw new Error("Invalid R2 original object key.");
  }
  const { client } = config();
  const url = new URL(objectUrl(objectKey));
  url.searchParams.set("X-Amz-Expires", String(PLAYBACK_URL_TTL_SECONDS));
  const signed = await client.sign(url, {
    method: "GET",
    aws: { signQuery: true, service: "s3", region: "auto" },
  });
  return signed.url;
}

export async function createR2MultipartSession(params: {
  userId: string;
  fileName: string;
  contentType: string;
  size: number;
}) {
  if (!params.contentType.startsWith("video/")) throw new Error("Choose a video file.");
  if (!Number.isInteger(params.size) || params.size <= 0 || params.size > MAX_FILE_SIZE) {
    throw new Error("Video must be 30 GB or smaller.");
  }

  const extension = params.fileName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) || "video";
  const key = `${params.userId}/${crypto.randomUUID()}/source.${extension}`;
  const query = new URLSearchParams({ uploads: "" });
  const { client } = config();
  const response = await client.fetch(objectUrl(key, query), {
    method: "POST",
    headers: { "Content-Type": params.contentType },
  });
  assertSuccess(response, "multipart initialization");
  const uploadId = readXmlTag(await response.text(), "UploadId");
  if (!uploadId) throw new Error("R2 did not return a multipart upload ID.");

  const session: UploadSession = {
    userId: params.userId,
    key,
    uploadId,
    size: params.size,
    expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  return {
    sessionToken: await issueSession(session),
    objectKey: key,
    partSizeBytes: PART_SIZE,
    partCount: Math.ceil(params.size / PART_SIZE),
  };
}

export async function signR2MultipartParts(params: {
  token: string;
  userId: string;
  partNumbers: number[];
}) {
  const session = await readSession(params.token, params.userId);
  const partCount = Math.ceil(session.size / PART_SIZE);
  if (
    params.partNumbers.length < 1 ||
    params.partNumbers.length > 100 ||
    params.partNumbers.some((n) => !Number.isInteger(n) || n < 1 || n > partCount)
  ) {
    throw new Error("Invalid R2 multipart part numbers.");
  }

  const { client } = config();
  const urls = await Promise.all(params.partNumbers.map(async (partNumber) => {
    const query = new URLSearchParams({
      partNumber: String(partNumber),
      uploadId: session.uploadId,
      "X-Amz-Expires": String(SIGNED_URL_TTL_SECONDS),
    });
    const signed = await client.sign(objectUrl(session.key, query), {
      method: "PUT",
      aws: { signQuery: true, service: "s3", region: "auto" },
    });
    return { partNumber, url: signed.url };
  }));
  return urls;
}

export async function listR2MultipartParts(params: { token: string; userId: string }) {
  const session = await readSession(params.token, params.userId);
  const query = new URLSearchParams({ uploadId: session.uploadId, "max-parts": "1000" });
  const { client } = config();
  const response = await client.fetch(objectUrl(session.key, query), { method: "GET" });
  assertSuccess(response, "list parts");
  const xml = await response.text();
  const parts = [...xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g)].map((match) => {
    const block = match[1] ?? "";
    const number = Number(readXmlTag(block, "PartNumber"));
    const etag = readXmlTag(block, "ETag");
    const size = Number(readXmlTag(block, "Size"));
    if (!Number.isInteger(number) || !etag || !Number.isFinite(size)) return null;
    return { partNumber: number, etag, size };
  }).filter((part): part is { partNumber: number; etag: string; size: number } => part !== null);
  return { parts };
}

export async function completeR2MultipartUpload(params: {
  token: string;
  userId: string;
  parts: { partNumber: number; etag: string }[];
}) {
  const session = await readSession(params.token, params.userId);
  const expectedCount = Math.ceil(session.size / PART_SIZE);
  const parts = [...params.parts].sort((a, b) => a.partNumber - b.partNumber);
  if (
    parts.length !== expectedCount ||
    parts.some((part, i) => part.partNumber !== i + 1 || !part.etag || part.etag.length > 300)
  ) {
    throw new Error("R2 upload is incomplete. Retry the missing parts.");
  }

  const actual = await listR2MultipartParts({ token: params.token, userId: params.userId });
  const mismatch = parts.map((part, i) => {
    const listed = actual.parts[i];
    return {
      partNumber: part.partNumber,
      listedPartNumber: listed?.partNumber ?? null,
      listedSizeBytes: listed?.size ?? null,
      partNumberMatches: listed?.partNumber === part.partNumber,
      etagMatches: !!listed && listed.etag === part.etag,
      normalizedEtagMatches: !!listed && normalizeEtag(listed.etag) === normalizeEtag(part.etag),
    };
  });
  if (actual.parts.length !== parts.length || mismatch.some((part) =>
    !part.partNumberMatches || !part.normalizedEtagMatches
  )) {
    console.error("[r2-upload] multipart part verification mismatch", {
      requestedPartCount: parts.length,
      listedPartCount: actual.parts.length,
      parts: mismatch,
    });
    throw new Error("R2 upload parts did not verify. Retry the missing parts.");
  }

  // Use R2's listed ETags as canonical values in the completion request.
  const body = `<CompleteMultipartUpload>${actual.parts.map((part) =>
    `<Part><PartNumber>${part.partNumber}</PartNumber><ETag>${xmlEscape(part.etag)}</ETag></Part>`,
  ).join("")}</CompleteMultipartUpload>`;
  const query = new URLSearchParams({ uploadId: session.uploadId });
  const { client } = config();
  const response = await client.fetch(objectUrl(session.key, query), {
    method: "POST",
    headers: { "Content-Type": "application/xml" },
    body,
  });
  assertSuccess(response, "multipart completion");
  const result = await response.text();
  if (readXmlTag(result, "Error")) throw new Error("R2 could not complete this upload.");
  return { objectKey: session.key, size: session.size };
}

export async function abortR2MultipartUpload(params: { token: string; userId: string }) {
  const session = await readSession(params.token, params.userId);
  const query = new URLSearchParams({ uploadId: session.uploadId });
  const { client } = config();
  const response = await client.fetch(objectUrl(session.key, query), { method: "DELETE" });
  if (!response.ok && response.status !== 404) assertSuccess(response, "multipart abort");
  return { ok: true };
}

/** Confirms an uploaded original exists and is owned by the authenticated user. */
export async function verifyR2OriginalObject(params: {
  userId: string;
  objectKey: string;
  expectedSize: number;
}) {
  if (!params.objectKey.startsWith(`${params.userId}/`)) {
    throw new Error("R2 object does not belong to this account.");
  }
  const { client } = config();
  const response = await client.fetch(objectUrl(params.objectKey), { method: "HEAD" });
  assertSuccess(response, "object verification");
  const size = Number(response.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size !== params.expectedSize) {
    throw new Error("Uploaded R2 file size did not match the selected video.");
  }
  return { size };
}

/** Deletes an object from one of the configured R2 buckets. */
export async function deleteR2Object(params: {
  userId: string;
  objectKey: string;
  bucket: "originals" | "media";
}) {
  if (!params.objectKey.startsWith(`${params.userId}/`)) {
    throw new Error("R2 object does not belong to this account.");
  }
  const bucket = params.bucket === "originals"
    ? process.env["R2_BUCKET_ORIGINALS"] || "vodsters-originals"
    : process.env["R2_BUCKET_MEDIA"] || "vodsters-media";
  const { client } = config();
  const response = await client.fetch(objectUrl(params.objectKey, undefined, bucket), { method: "DELETE" });
  if (!response.ok && response.status !== 404) assertSuccess(response, "object deletion");
}

/** Deletes every media object for a video, including HLS segments. */
export async function deleteR2Prefix(params: { userId: string; prefix: string }) {
  if (!params.prefix.startsWith(`${params.userId}/`) || !params.prefix.endsWith("/")) {
    throw new Error("R2 prefix does not belong to this account.");
  }
  const bucket = process.env["R2_BUCKET_MEDIA"] || "vodsters-media";
  const { client } = config();
  let continuationToken: string | null = null;
  do {
    const query = new URLSearchParams({ "list-type": "2", prefix: params.prefix });
    if (continuationToken) query.set("continuation-token", continuationToken);
    const listed = await client.fetch(objectUrl("", query, bucket), { method: "GET" });
    assertSuccess(listed, "media listing");
    const xml = await listed.text();
    const keys = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)]
      .map((match) => readXmlTag(match[1] ?? "", "Key"))
      .filter((key): key is string => Boolean(key));
    if (keys.length > 0) {
      const body = `<Delete>${keys.map((key) => `<Object><Key>${xmlEscape(key)}</Key></Object>`).join("")}<Quiet>true</Quiet></Delete>`;
      const response = await client.fetch(objectUrl("", new URLSearchParams({ delete: "" }), bucket), {
        method: "POST",
        headers: { "Content-Type": "application/xml" },
        body,
      });
      assertSuccess(response, "media deletion");
    }
    continuationToken = readXmlTag(xml, "NextContinuationToken");
  } while (continuationToken);
}

/** Aborts stale multipart uploads left behind by closed tabs or expired sessions. */
export async function sweepStaleR2MultipartUploads(olderThanHours = 24) {
  const { client } = config();
  const bucket = process.env["R2_BUCKET_ORIGINALS"] || "vodsters-originals";
  const cutoff = Date.now() - olderThanHours * 60 * 60 * 1000;
  let keyMarker: string | null = null;
  let uploadIdMarker: string | null = null;
  let aborted = 0;

  do {
    const query = new URLSearchParams({ uploads: "", "max-uploads": "1000" });
    if (keyMarker) query.set("key-marker", keyMarker);
    if (uploadIdMarker) query.set("upload-id-marker", uploadIdMarker);
    const listed = await client.fetch(objectUrl("", query, bucket), { method: "GET" });
    assertSuccess(listed, "multipart listing");
    const xml = await listed.text();
    const uploads = [...xml.matchAll(/<Upload>([\s\S]*?)<\/Upload>/g)].map((match) => {
      const block = match[1] ?? "";
      return {
        key: readXmlTag(block, "Key"),
        uploadId: readXmlTag(block, "UploadId"),
        initiated: readXmlTag(block, "Initiated"),
      };
    });
    for (const upload of uploads) {
      if (!upload.key || !upload.uploadId || !upload.initiated) continue;
      const initiatedAt = Date.parse(upload.initiated);
      if (Number.isFinite(initiatedAt) && initiatedAt < cutoff) {
        const query = new URLSearchParams({ uploadId: upload.uploadId });
        const response = await client.fetch(objectUrl(upload.key, query, bucket), { method: "DELETE" });
        if (!response.ok && response.status !== 404) assertSuccess(response, "stale upload abort");
        aborted++;
      }
    }
    keyMarker = readXmlTag(xml, "NextKeyMarker");
    uploadIdMarker = readXmlTag(xml, "NextUploadIdMarker");
    if (readXmlTag(xml, "IsTruncated") !== "true") break;
  } while (keyMarker && uploadIdMarker);

  return { aborted };
}
