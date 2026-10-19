import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { Readable, Transform } from "node:stream";
import { fileURLToPath } from "node:url";

// Load the processor project's .env regardless of whether the command is run
// from the project root or from its scripts/ directory. Existing shell env vars
// still take precedence because dotenv does not override by default.
dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

const args = new Set(process.argv.slice(2));
const execute = args.has("--execute");
const help = args.has("--help") || args.has("-h");
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.slice("--limit=".length)) : Infinity;

if (help) {
  console.log(`Usage: node scripts/stream_to_r2_videos_migration_tool.js [--execute] [--limit=N]

Without --execute, lists pending Stream videos without downloading or changing anything.
With --execute, downloads each ready Stream MP4, uploads it to the R2 originals bucket,
and attaches its R2 source key to the existing podcast row. The tool is safe to rerun.`);
  process.exit(0);
}
if (!(limit > 0)) throw new Error("--limit must be a positive number");

const required = [
  "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "STREAM_ACCOUNT_ID", "STREAM_API_TOKEN",
  "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY",
];
for (const name of required) if (!process.env[name]) throw new Error(`Missing required environment variable: ${name}`);

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
});
const originalsBucket = process.env.R2_BUCKET_ORIGINALS || "vodsters-originals";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function streamApi(uid, method) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(process.env.STREAM_ACCOUNT_ID)}/stream/${encodeURIComponent(uid)}/downloads`;
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${process.env.STREAM_API_TOKEN}` },
    signal: AbortSignal.timeout(30_000),
  });
  const payload = await response.json().catch(() => ({}));
  return { response, payload };
}

async function waitForDownload(uid) {
  // POST starts Stream's MP4 download generation. If it was already requested,
  // the GET status below lets this run continue instead of duplicating work.
  let { response, payload } = await streamApi(uid, "POST");
  if (!response.ok || payload.success === false) {
    const current = await streamApi(uid, "GET");
    if (!current.response.ok || current.payload.success === false) {
      throw new Error(`Stream could not prepare MP4 (${response.status}): ${JSON.stringify(payload.errors || payload)}`);
    }
    ({ response, payload } = current);
  }

  const deadline = Date.now() + Number(process.env.STREAM_DOWNLOAD_PREP_TIMEOUT_MS || 6 * 60 * 60 * 1000);
  while (Date.now() < deadline) {
    const item = payload.result?.default;
    if (item?.status === "ready" && item.url) return item.url;
    if (item?.status === "error" || item?.status === "failed") {
      throw new Error(`Stream MP4 generation failed: ${JSON.stringify(item)}`);
    }
    await sleep(10_000);
    ({ response, payload } = await streamApi(uid, "GET"));
    if (!response.ok || payload.success === false) {
      throw new Error(`Stream download status request failed (${response.status}): ${JSON.stringify(payload.errors || payload)}`);
    }
  }
  throw new Error("Timed out waiting for Stream to prepare the MP4 download.");
}

function isNotFound(error) {
  return error?.name === "NotFound" || error?.name === "NoSuchKey" || error?.$metadata?.httpStatusCode === 404;
}

async function uploadFromStream(url, key) {
  const response = await fetch(url, { signal: AbortSignal.timeout(Number(process.env.STREAM_DOWNLOAD_TIMEOUT_MS || 12 * 60 * 60 * 1000)) });
  if (!response.ok || !response.body) throw new Error(`Could not download Stream MP4 (${response.status})`);

  let byteCount = 0;
  const meter = new Transform({
    transform(chunk, _encoding, callback) {
      byteCount += chunk.length;
      callback(null, chunk);
    },
  });
  const body = Readable.fromWeb(response.body).pipe(meter);
  const upload = new Upload({
    client: s3,
    params: {
      Bucket: originalsBucket,
      Key: key,
      Body: body,
      ContentType: "video/mp4",
      ContentLength: response.headers.get("content-length") ? Number(response.headers.get("content-length")) : undefined,
      Metadata: { migration: "cloudflare-stream", migrated: "true" },
    },
    partSize: 32 * 1024 * 1024,
    queueSize: 2,
    leavePartsOnError: false,
  });
  await upload.done();
  return byteCount;
}

async function getPendingRows() {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from("podcasts")
      .select("id,user_id,cloudflare_uid,status,r2_original_key")
      .not("cloudflare_uid", "is", null)
      .is("r2_original_key", null)
      .order("created_at", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Could not list Stream videos: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return rows.slice(0, limit);
}

async function migrateRow(row) {
  const objectKey = `${row.user_id}/${row.id}/source.mp4`;
  const mediaPrefix = `${row.user_id}/${row.id}/hls/`;
  let sizeBytes;

  try {
    const existing = await s3.send(new HeadObjectCommand({ Bucket: originalsBucket, Key: objectKey }));
    sizeBytes = existing.ContentLength;
    console.log(`[${row.id}] Found prior R2 upload; reusing it.`);
  } catch (error) {
    if (!isNotFound(error)) throw error;
    const downloadUrl = await waitForDownload(row.cloudflare_uid);
    sizeBytes = await uploadFromStream(downloadUrl, objectKey);
  }

  const patch = {
    r2_original_key: objectKey,
    r2_media_prefix: mediaPrefix,
    source_size_bytes: sizeBytes || null,
    processing_error: null,
  };
  // Keep ready videos visible and playing from Stream while their R2 copies are
  // transcoded. Non-ready rows enter the existing processing queue.
  if (row.status !== "ready") patch.status = "processing";

  const { data, error } = await supabase.from("podcasts").update(patch)
    .eq("id", row.id)
    .eq("cloudflare_uid", row.cloudflare_uid)
    .is("r2_original_key", null)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`Could not attach R2 source to podcast: ${error.message}`);
  if (!data) throw new Error("Podcast changed during migration; leaving the uploaded R2 source for a safe retry.");
  console.log(`[${row.id}] R2 source attached (${sizeBytes ?? "unknown"} bytes); owner and visibility unchanged.`);
}

const pending = await getPendingRows();
console.log(`${execute ? "Execution" : "Dry run"}: ${pending.length} pending Stream video(s)${Number.isFinite(limit) ? ` (limit ${limit})` : ""}.`);
if (!execute) {
  for (const row of pending) console.log(`  ${row.id} | owner ${row.user_id} | status ${row.status} | Stream ${row.cloudflare_uid}`);
  console.log("Run again with --execute to migrate these videos.");
  process.exit(0);
}

let succeeded = 0;
let failed = 0;
for (const row of pending) {
  try {
    await migrateRow(row);
    succeeded++;
  } catch (error) {
    failed++;
    console.error(`[${row.id}] Migration failed:`, error instanceof Error ? error.message : error);
  }
}
console.log(`Migration pass finished: ${succeeded} uploaded, ${failed} failed, ${pending.length - succeeded - failed} pending due to limit.`);
if (failed) process.exitCode = 1;
