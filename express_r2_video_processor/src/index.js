import express from "express";
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";

const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_PUBLIC_BASE_URL"];
for (const name of required) if (!process.env[name]) throw new Error(`Missing required environment variable: ${name}`);

const port = Number(process.env.PORT || 3001);
const pollMs = Math.max(1000, Number(process.env.POLL_INTERVAL_MS || 10000));
const workerId = process.env.WORKER_ID || `worker-${randomUUID()}`;
const originalsBucket = process.env.R2_BUCKET_ORIGINALS || "vodsters-originals";
const mediaBucket = process.env.R2_BUCKET_MEDIA || "vodsters-media";
const publicBase = process.env.R2_PUBLIC_BASE_URL.replace(/\/+$/, "");
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
});
const app = express();
app.get("/health", (_req, res) => res.json({ ok: true, workerId }));
const server = app.listen(port, "0.0.0.0", () => console.log(`[processor] ${workerId} listening on ${port}`));

const variants = [
  { height: 1080, bandwidth: 5000000, maxrate: "5350k", bufsize: "7500k" },
  { height: 720, bandwidth: 2800000, maxrate: "2996k", bufsize: "4200k" },
  { height: 360, bandwidth: 900000, maxrate: "990k", bufsize: "1350k" },
  { height: 300, bandwidth: 650000, maxrate: "715k", bufsize: "975k" },
];
const minDurationSeconds = 300;
const exemptEmail = "santyofff@gmail.com";

function run(binary, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr = (stderr + chunk.toString()).slice(-12000); });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`${binary} exited ${code}: ${stderr}`)));
  });
}

async function downloadSource(key, destination) {
  const result = await s3.send(new GetObjectCommand({ Bucket: originalsBucket, Key: key }));
  if (!result.Body) throw new Error("R2 returned an empty source object");
  await pipeline(result.Body, createWriteStream(destination));
}

async function uploadFile(localPath, key, contentType) {
  await s3.send(new PutObjectCommand({
    Bucket: mediaBucket,
    Key: key,
    Body: createReadStream(localPath),
    ContentType: contentType,
    CacheControl: "public, max-age=31536000, immutable",
  }));
}

async function removePrefix(prefix) {
  let continuationToken;
  do {
    const { ListObjectsV2Command } = await import("@aws-sdk/client-s3");
    const result = await s3.send(new ListObjectsV2Command({ Bucket: mediaBucket, Prefix: prefix, ContinuationToken: continuationToken }));
    const keys = (result.Contents || []).map((item) => item.Key).filter(Boolean);
    await Promise.all(keys.map((Key) => s3.send(new DeleteObjectCommand({ Bucket: mediaBucket, Key }))));
    continuationToken = result.IsTruncated ? result.NextContinuationToken : undefined;
  } while (continuationToken);
}

async function probe(inputPath) {
  const { stdout } = await new Promise((resolve, reject) => {
    const child = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,height,width", "-of", "json", inputPath], { stdio: ["ignore", "pipe", "pipe"] });
    let out = ""; let err = "";
    child.stdout.on("data", (chunk) => { out += chunk.toString(); });
    child.stderr.on("data", (chunk) => { err += chunk.toString(); });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve({ stdout: out }) : reject(new Error(`ffprobe failed: ${err}`)));
  });
  const metadata = JSON.parse(stdout);
  const video = metadata.streams?.find((stream) => stream.codec_type === "video");
  const duration = Number(metadata.format?.duration);
  if (!video || !Number.isFinite(duration) || duration <= 0) throw new Error("File does not contain a readable video stream");
  return { duration, height: Number(video.height), width: Number(video.width) };
}

function masterPlaylist(outputs) {
  const lines = ["#EXTM3U", "#EXT-X-VERSION:3"];
  for (const item of outputs) {
    const width = Math.max(2, Math.round(item.sourceWidth * item.height / item.sourceHeight / 2) * 2);
    lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${item.bandwidth},AVERAGE-BANDWIDTH=${Math.round(item.bandwidth * 0.85)},RESOLUTION=${width}x${item.height}`);
    lines.push(`${item.height}p/index.m3u8`);
  }
  return `${lines.join("\n")}\n`;
}

async function notifyReady(row) {
  if (row.status === "ready") return;
  try {
    const { data: claimed, error } = await supabase.from("podcasts")
      .update({ discord_announced_at: new Date().toISOString() })
      .eq("id", row.id).eq("status", "ready").eq("visibility", "Public")
      .is("discord_announced_at", null).select("id,user_id,title").maybeSingle();
    if (error || !claimed) return;
    const { data: subscriptions } = await supabase.from("subscriptions").select("subscriber_id").eq("creator_id", row.user_id).eq("notify", "all");
    const ids = [...new Set((subscriptions || []).map((item) => item.subscriber_id))].filter((id) => id !== row.user_id);
    for (let i = 0; i < ids.length; i += 500) {
      const { error: insertError } = await supabase.from("notifications").insert(ids.slice(i, i + 500).map((user_id) => ({ user_id, actor_id: row.user_id, type: "new_video", podcast_id: row.id, snippet: row.title.slice(0, 140) })));
      if (insertError) console.error("[notify] insert failed", insertError.message);
    }
    const webhook = process.env.DISCORD_WEBHOOK_URL;
    if (webhook) {
      const { data: profile } = await supabase.from("channel_profiles").select("display_name,handle").eq("user_id", row.user_id).maybeSingle();
      const name = profile?.display_name || profile?.handle || "a creator";
      const response = await fetch(webhook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: `New video from ${name}!\nhttps://vodsters.com/watch/${row.id}`, allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(5000) });
      if (!response.ok) console.error("[discord] webhook returned", response.status);
    }
  } catch (error) {
    console.error("[notify] ready-video notification failed", error);
  }
}

async function finishError(job, message) {
  await supabase.from("podcasts").update({
    status: job.status === "ready" ? "ready" : "error",
    processing_error: message.slice(0, 1000),
    processing_worker_id: null,
    processing_claimed_at: job.status === "ready" ? new Date().toISOString() : null,
  }).eq("id", job.id).eq("processing_worker_id", workerId).in("status", ["processing", "ready"]);
}

async function processJob(job) {
  const tempRoot = process.env.TMP_DIR || tmpdir();
  await mkdir(tempRoot, { recursive: true });
  const workDir = await mkdtemp(path.join(tempRoot, "vodsters-job-"));
  const heartbeat = setInterval(() => {
    void supabase.rpc("heartbeat_r2_processing_job", { podcast_id: job.id, worker_id: workerId }).then(({ error }) => {
      if (error) console.error("[queue] heartbeat failed", error.message);
    });
  }, 60_000);
  heartbeat.unref();
  const sourcePath = path.join(workDir, "source");
  const prefix = job.r2_media_prefix;
  try {
    if (!job.r2_original_key || !prefix || !prefix.startsWith(`${job.user_id}/`)) throw new Error("Podcast has invalid R2 source or output keys");
    await downloadSource(job.r2_original_key, sourcePath);
    const metadata = await probe(sourcePath);
    const { data: auth } = await supabase.auth.admin.getUserById(job.user_id);
    if (metadata.duration < minDurationSeconds && auth.user?.email?.toLowerCase() !== exemptEmail) {
      await s3.send(new DeleteObjectCommand({ Bucket: originalsBucket, Key: job.r2_original_key }));
      await finishError(job, "Video is shorter than the minimum allowed duration.");
      return;
    }

    const selected = variants.filter((item) => item.height <= metadata.height);
    if (selected.length === 0) throw new Error("Source video is below the minimum supported 300p resolution");
    const outputs = [];
    for (const rendition of selected) {
      const dir = path.join(workDir, `${rendition.height}p`);
      await (await import("node:fs/promises")).mkdir(dir);
      const playlistPath = path.join(dir, "index.m3u8");
      const segmentPattern = path.join(dir, "segment_%05d.ts");
      await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", sourcePath, "-map", "0:v:0", "-map", "0:a:0?", "-vf", `scale=-2:min(${rendition.height}\\,ih)`, "-c:v", "libx264", "-preset", process.env.FFMPEG_PRESET || "veryfast", "-profile:v", "high", "-pix_fmt", "yuv420p", "-b:v", `${Math.round(rendition.bandwidth * 0.88 / 1000)}k`, "-maxrate", rendition.maxrate, "-bufsize", rendition.bufsize, "-g", "180", "-keyint_min", "180", "-sc_threshold", "0", "-force_key_frames", "expr:gte(t,n_forced*6)", "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-f", "hls", "-hls_time", "6", "-hls_playlist_type", "vod", "-hls_flags", "independent_segments", "-hls_segment_filename", segmentPattern, playlistPath]);
      const files = await (await import("node:fs/promises")).readdir(dir);
      for (const file of files) {
        const type = file.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "video/mp2t";
        await uploadFile(path.join(dir, file), `${prefix}${rendition.height}p/${file}`, type);
      }
      outputs.push({ height: rendition.height, bandwidth: rendition.bandwidth, sourceHeight: metadata.height, sourceWidth: metadata.width });
      console.log(`[job ${job.id}] uploaded ${rendition.height}p HLS`);
    }

    const thumbPath = path.join(workDir, "thumbnail.jpg");
    await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", "1", "-i", sourcePath, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "3", thumbPath]);
    const thumbnailKey = `${prefix}thumbnail.jpg`;
    await uploadFile(thumbPath, thumbnailKey, "image/jpeg");
    const masterKey = `${prefix}master.m3u8`;
    const masterPath = path.join(workDir, "master.m3u8");
    await (await import("node:fs/promises")).writeFile(masterPath, masterPlaylist(outputs));
    await uploadFile(masterPath, masterKey, "application/vnd.apple.mpegurl");

    const { error } = await supabase.from("podcasts").update({
      status: "ready", duration_seconds: metadata.duration, r2_playback_key: masterKey,
      r2_thumbnail_key: thumbnailKey, processing_error: null,
      thumbnail_url: job.thumbnail_url || `${publicBase}/${thumbnailKey.split("/").map(encodeURIComponent).join("/")}`,
      processing_worker_id: null, processing_claimed_at: null,
    }).eq("id", job.id).eq("processing_worker_id", workerId).in("status", ["processing", "ready"]);
    if (error) throw new Error(`Supabase completion update failed: ${error.message}`);
    console.log(`[job ${job.id}] ready (${Math.round(metadata.duration)}s, ${outputs.map((o) => o.height).join("p/")}p)`);
    await notifyReady(job);
  } catch (error) {
    console.error(`[job ${job.id}] failed`, error);
    if (prefix) await removePrefix(prefix).catch((cleanupError) => console.error("[cleanup] media prefix removal failed", cleanupError));
    await finishError(job, error instanceof Error ? error.message : "Unknown processing error");
  } finally {
    clearInterval(heartbeat);
    await rm(workDir, { recursive: true, force: true });
  }
}

let stopping = false;
let active = false;
async function poll() {
  if (stopping || active) return;
  active = true;
  try {
    const { data, error } = await supabase.rpc("claim_r2_processing_job", { worker_id: workerId });
    if (error) throw error;
    const job = data?.[0];
    if (job) await processJob(job);
  } catch (error) {
    console.error("[queue] poll failed", error);
  } finally {
    active = false;
    if (!stopping) setTimeout(() => void poll(), pollMs).unref();
  }
}
void poll();

async function shutdown() {
  stopping = true;
  server.close();
  const deadline = Date.now() + 30_000;
  while (active && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 250));
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
