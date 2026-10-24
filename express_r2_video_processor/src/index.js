import express from "express";
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";

const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_PUBLIC_BASE_URL"];
for (const name of required) if (!process.env[name]) throw new Error(`Missing required environment variable: ${name}`);

const port = Number(process.env.PORT || 3001);
const pollMs = Math.max(1000, Number(process.env.POLL_INTERVAL_MS || 10000));
const idleLogIntervalMs = Math.max(pollMs, Number(process.env.IDLE_LOG_INTERVAL_MS || 60000));
const rawRenditionConcurrency = Number(process.env.FFMPEG_RENDITION_CONCURRENCY || 2);
const renditionConcurrency = Math.min(4, Math.max(1, Number.isFinite(rawRenditionConcurrency) ? Math.floor(rawRenditionConcurrency) : 2));
const ffmpegThreadsPerRendition = Math.max(1, Math.floor(availableParallelism() / renditionConcurrency));
const workerId = process.env.WORKER_ID || `worker-${randomUUID()}`;
const originalsBucket = process.env.R2_BUCKET_ORIGINALS || "vodsters-originals";
const mediaBucket = process.env.R2_BUCKET_MEDIA || "vodsters-media";
const originalCleanupEnabled = process.env.R2_ORIGINAL_CLEANUP_ENABLED === "true";
const originalRetentionMs = 7 * 24 * 60 * 60 * 1000;
const originalCleanupIntervalMs = 24 * 60 * 60 * 1000;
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
  { height: 1080, bandwidth: 3800000, crf: 23, maxrate: "3500k", bufsize: "7000k" },
  { height: 720, bandwidth: 2400000, crf: 23, maxrate: "2200k", bufsize: "4400k" },
  //{ height: 480, bandwidth: 1200000, crf: 23, maxrate: "1100k", bufsize: "2200k" },
  { height: 360, bandwidth: 750000, crf: 23, maxrate: "700k", bufsize: "1400k" },
];

const minDurationSeconds = 300;
const maxProcessingAttempts = 5;
const exemptEmail = "santyofff@gmail.com";

async function mapWithConcurrency(items, concurrency, task) {
  const results = new Array(items.length);
  let nextIndex = 0;
  let firstError;
  const workers = Array.from({ length: Math.min(items.length, concurrency) }, async () => {
    while (!firstError) {
      const index = nextIndex++;
      if (index >= items.length) return;
      try {
        results[index] = await task(items[index], index);
      } catch (error) {
        firstError ??= error;
      }
    }
  });
  await Promise.all(workers);
  if (firstError) throw firstError;
  return results;
}

function run(binary, args, { podcastId, label } = {}) {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const child = spawn(binary, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    let settled = false;
    console.log(`[job ${podcastId}] ${binary} ${label} started`);
    const progress = setInterval(() => {
      console.log(`[job ${podcastId}] ${binary} ${label} still running (${Math.round((Date.now() - startedAt) / 1000)}s elapsed)`);
    }, Math.max(5000, Number(process.env.PROCESSING_PROGRESS_LOG_INTERVAL_MS || 30000)));
    progress.unref();
    child.stderr.on("data", (chunk) => { stderr = (stderr + chunk.toString()).slice(-12000); });
    child.once("error", (error) => {
      settled = true;
      clearInterval(progress);
      reject(error);
    });
    child.once("close", (code) => {
      if (settled) return;
      clearInterval(progress);
      const elapsedSeconds = Math.round((Date.now() - startedAt) / 1000);
      if (code === 0) {
        console.log(`[job ${podcastId}] ${binary} ${label} finished (${elapsedSeconds}s)`);
        resolve();
      } else {
        reject(new Error(`${binary} ${label} exited ${code} after ${elapsedSeconds}s: ${stderr}`));
      }
    });
  });
}

async function withProgress(podcastId, label, operation) {
  const startedAt = Date.now();
  const interval = setInterval(() => {
    console.log(`[job ${podcastId}] ${label} still running (${Math.round((Date.now() - startedAt) / 1000)}s elapsed)`);
  }, Math.max(5000, Number(process.env.PROCESSING_PROGRESS_LOG_INTERVAL_MS || 30000)));
  interval.unref();
  try {
    return await operation();
  } finally {
    clearInterval(interval);
  }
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

async function finishError(job, message, { retryable = true } = {}) {
  const willRetry = retryable && Number(job.processing_attempts) < maxProcessingAttempts;
  const { data, error } = await supabase.from("podcasts").update({
    status: willRetry ? "processing" : "error",
    processing_error: message.slice(0, 1000),
    processing_worker_id: null,
    processing_claimed_at: willRetry ? new Date().toISOString() : null,
  }).eq("id", job.id).eq("processing_worker_id", workerId).in("status", ["processing", "ready"]).select("id,status").maybeSingle();
  if (error) {
    console.error(`[job ${job.id}] failed to save processing failure state`, error.message);
  } else if (!data) {
    console.error(`[job ${job.id}] did not save processing failure state: worker claim no longer matches`);
  } else {
    console.error(`[job ${job.id}] marked ${data.status} after processing failure`, { attempts: job.processing_attempts, willRetry });
  }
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
    console.log(`[job ${job.id}] downloading original from R2`, { key: job.r2_original_key, bucket: originalsBucket });
    const downloadStartedAt = Date.now();
    await withProgress(job.id, "downloading original from R2", () => downloadSource(job.r2_original_key, sourcePath));
    console.log(`[job ${job.id}] original download finished (${Math.round((Date.now() - downloadStartedAt) / 1000)}s)`);
    console.log(`[job ${job.id}] probing source with ffprobe`);
    const metadata = await probe(sourcePath);
    console.log(`[job ${job.id}] source probe finished`, { durationSeconds: Math.round(metadata.duration), width: metadata.width, height: metadata.height });
    const { data: auth } = await supabase.auth.admin.getUserById(job.user_id);
    if (metadata.duration < minDurationSeconds && auth.user?.email?.toLowerCase() !== exemptEmail) {
      await s3.send(new DeleteObjectCommand({ Bucket: originalsBucket, Key: job.r2_original_key }));
      await finishError(job, "Video is shorter than the minimum allowed duration.", { retryable: false });
      return;
    }

    const selected = variants.filter((item) => item.height <= metadata.height);
    if (selected.length === 0) throw new Error("Source video is below the minimum supported 300p resolution");
    const activeRenditionConcurrency = Math.min(renditionConcurrency, selected.length);
    console.log(`[job ${job.id}] transcode plan`, {
      renditions: selected.map((item) => item.height),
      parallelRenditions: activeRenditionConcurrency,
      ffmpegThreadsPerRendition,
    });
    const outputs = await mapWithConcurrency(selected, activeRenditionConcurrency, async (rendition) => {
      const dir = path.join(workDir, `${rendition.height}p`);
      await (await import("node:fs/promises")).mkdir(dir);
      const playlistPath = path.join(dir, "index.m3u8");
      const segmentPattern = path.join(dir, "segment_%05d.ts");
      await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", sourcePath, "-map", "0:v:0", "-map", "0:a:0?", "-vf", `scale=-2:min(${rendition.height}\\,ih)`, "-c:v", "libx264", "-threads", String(ffmpegThreadsPerRendition), "-preset", process.env.FFMPEG_PRESET || "medium", "-profile:v", "high", "-pix_fmt", "yuv420p", "-crf", String(rendition.crf), "-maxrate", rendition.maxrate, "-bufsize", rendition.bufsize, "-g", "180", "-keyint_min", "180", "-sc_threshold", "0", "-force_key_frames", "expr:gte(t,n_forced*6)", "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-f", "hls", "-hls_time", "6", "-hls_playlist_type", "vod", "-hls_flags", "independent_segments", "-hls_segment_filename", segmentPattern, playlistPath], { podcastId: job.id, label: `transcode ${rendition.height}p` });
      const files = await (await import("node:fs/promises")).readdir(dir);
      console.log(`[job ${job.id}] uploading ${rendition.height}p HLS files`, { fileCount: files.length, prefix: `${prefix}${rendition.height}p/` });
      await withProgress(job.id, `uploading ${rendition.height}p HLS to R2`, async () => {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const type = file.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "video/mp2t";
          await uploadFile(path.join(dir, file), `${prefix}${rendition.height}p/${file}`, type);
          if ((i + 1) % 10 === 0 || i + 1 === files.length) console.log(`[job ${job.id}] uploaded ${rendition.height}p files`, { uploaded: i + 1, total: files.length });
        } 
      });  
      console.log(`[job ${job.id}] uploaded ${rendition.height}p HLS`);
      return { height: rendition.height, bandwidth: rendition.bandwidth, sourceHeight: metadata.height, sourceWidth: metadata.width };
    });

    let thumbnailKey = job.r2_thumbnail_key || null;
    if (job.thumbnail_url) {
      console.log(`[job ${job.id}] keeping existing uploaded thumbnail; skipping FFmpeg thumbnail extraction`, {
        thumbnailUrl: job.thumbnail_url,
      });
    } else {
      console.log(`[job ${job.id}] extracting thumbnail`);
      const thumbPath = path.join(workDir, "thumbnail.jpg");
      await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", "1", "-i", sourcePath, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "3", thumbPath], { podcastId: job.id, label: "extract thumbnail" });
      thumbnailKey = `${prefix}thumbnail.jpg`;
      console.log(`[job ${job.id}] uploading thumbnail`, { key: thumbnailKey });
      await withProgress(job.id, "uploading thumbnail to R2", () => uploadFile(thumbPath, thumbnailKey, "image/jpeg"));
      console.log(`[job ${job.id}] thumbnail uploaded`);
    }
    const masterKey = `${prefix}master.m3u8`;
    const masterPath = path.join(workDir, "master.m3u8");
    await (await import("node:fs/promises")).writeFile(masterPath, masterPlaylist(outputs));
    console.log(`[job ${job.id}] uploading master playlist`, { key: masterKey, renditionCount: outputs.length });
    await withProgress(job.id, "uploading master playlist to R2", () => uploadFile(masterPath, masterKey, "application/vnd.apple.mpegurl"));
    console.log(`[job ${job.id}] master playlist uploaded`);

    console.log(`[job ${job.id}] updating podcast row in Supabase`);
    const { data: updated, error } = await withProgress(job.id, "saving processing result to Supabase", () => supabase.from("podcasts").update({
      status: "ready", duration_seconds: metadata.duration, r2_playback_key: masterKey,
      r2_thumbnail_key: thumbnailKey, processing_error: null,
      thumbnail_url: job.thumbnail_url || `${publicBase}/${thumbnailKey.split("/").map(encodeURIComponent).join("/")}`,
      processing_worker_id: null, processing_claimed_at: null,
    }).eq("id", job.id).eq("processing_worker_id", workerId).in("status", ["processing", "ready"]).select("id,status").maybeSingle());
    if (error) throw new Error(`Supabase completion update failed: ${error.message}`);
    if (!updated) throw new Error("Supabase completion update matched no claimed podcast row");
    console.log(`[job ${job.id}] Supabase row updated successfully`);
    console.log(`[job ${job.id}] ready (${Math.round(metadata.duration)}s, ${outputs.map((o) => o.height).join("p/")}p)`);
    await notifyReady(job);
  } catch (error) {
    console.error(`[job ${job.id}] failed`, error);
    // Do not delete the shared video prefix here: it may contain a previously
    // published version. Partial attempt files are safer to clean separately.
    await finishError(job, error instanceof Error ? error.message : "Unknown processing error");
  } finally {
    clearInterval(heartbeat);
    await rm(workDir, { recursive: true, force: true });
  }
}

function isObjectNotFound(error) {
  return error?.name === "NotFound" || error?.name === "NoSuchKey" ||
    error?.Code === "NotFound" || error?.Code === "NoSuchKey" ||
    error?.$metadata?.httpStatusCode === 404;
}

function hasExpectedR2Keys(row) {
  return typeof row.user_id === "string" &&
    typeof row.r2_original_key === "string" &&
    row.r2_original_key.startsWith(`${row.user_id}/`) &&
    typeof row.r2_media_prefix === "string" &&
    row.r2_media_prefix.startsWith(`${row.user_id}/`) &&
    typeof row.r2_playback_key === "string" &&
    row.r2_playback_key.startsWith(row.r2_media_prefix);
}

let cleanupActive = false;
async function cleanupAgedOriginals() {
  if (!originalCleanupEnabled || cleanupActive || stopping) return;
  cleanupActive = true;
  const cutoff = new Date(Date.now() - originalRetentionMs);
  const cutoffIso = cutoff.toISOString();
  const counts = { candidates: 0, deleted: 0, alreadyMissing: 0, mediaMissing: 0, sourceTooNew: 0, changed: 0, invalidKeys: 0, errors: 0 };
  const pageSize = 200;
  let offset = 0;

  console.log("[original-cleanup] daily cleanup started", {
    originalsBucket,
    mediaBucket,
    retentionDays: 7,
    cutoff: cutoffIso,
  });

  try {
    while (!stopping) {
      const { data: rows, error } = await supabase.from("podcasts")
        .select("id,user_id,status,created_at,processing_worker_id,r2_original_key,r2_media_prefix,r2_playback_key")
        .eq("status", "ready")
        .is("processing_worker_id", null)
        .not("r2_original_key", "is", null)
        .not("r2_playback_key", "is", null)
        .lt("created_at", cutoffIso)
        .order("created_at", { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Could not list cleanup candidates: ${error.message}`);
      if (!rows?.length) break;
      counts.candidates += rows.length;

      for (const row of rows) {
        if (stopping) break;
        if (!hasExpectedR2Keys(row)) {
          counts.invalidKeys++;
          console.error(`[original-cleanup] skipped ${row.id}: R2 keys do not match the owner's media prefix`);
          continue;
        }

        try {
          await s3.send(new HeadObjectCommand({ Bucket: mediaBucket, Key: row.r2_playback_key }));
        } catch (headError) {
          if (isObjectNotFound(headError)) {
            counts.mediaMissing++;
            console.warn(`[original-cleanup] retained ${row.id}: playback object is missing from ${mediaBucket}`);
          } else {
            counts.errors++;
            console.error(`[original-cleanup] could not verify playback object for ${row.id}`, headError);
          }
          continue;
        }

        let sourceHead;
        try {
          sourceHead = await s3.send(new HeadObjectCommand({ Bucket: originalsBucket, Key: row.r2_original_key }));
        } catch (headError) {
          if (isObjectNotFound(headError)) {
            counts.alreadyMissing++;
          } else {
            counts.errors++;
            console.error(`[original-cleanup] could not inspect original for ${row.id}`, headError);
          }
          continue;
        }

        if (!sourceHead.LastModified || sourceHead.LastModified > cutoff) {
          counts.sourceTooNew++;
          continue;
        }

        // Recheck the row immediately before deletion in case processing or
        // metadata changed while the object checks were running.
        const { data: current, error: currentError } = await supabase.from("podcasts")
          .select("id")
          .eq("id", row.id)
          .eq("status", "ready")
          .is("processing_worker_id", null)
          .eq("r2_original_key", row.r2_original_key)
          .eq("r2_playback_key", row.r2_playback_key)
          .eq("r2_media_prefix", row.r2_media_prefix)
          .lt("created_at", cutoffIso)
          .maybeSingle();
        if (currentError) {
          counts.errors++;
          console.error(`[original-cleanup] could not recheck ${row.id} before deleting`, currentError.message);
          continue;
        }
        if (!current) {
          counts.changed++;
          continue;
        }

        try {
          await s3.send(new DeleteObjectCommand({ Bucket: originalsBucket, Key: row.r2_original_key }));
          counts.deleted++;
          // Keep the key in the row: the current database constraint requires
          // it for ready videos. The missing-object check makes later runs safe.
          console.log(`[original-cleanup] deleted original for ${row.id}`, { key: row.r2_original_key });
        } catch (deleteError) {
          counts.errors++;
          console.error(`[original-cleanup] could not delete original for ${row.id}`, deleteError);
        }
      }

      if (rows.length < pageSize) break;
      offset += rows.length;
    }

    console.log("[original-cleanup] daily cleanup finished", counts);
  } catch (error) {
    console.error("[original-cleanup] daily cleanup failed", error);
  } finally {
    cleanupActive = false;
  }
}

let stopping = false;
let active = false;
let lastIdleLogAt = 0;
async function poll() {
  if (stopping || active) return;
  active = true;
  try {
    const { data, error } = await supabase.rpc("claim_r2_processing_job", { worker_id: workerId });
    if (error) throw error;
    const job = data?.[0];
    if (job) {
      lastIdleLogAt = Date.now();
      console.log("[queue] claimed job", {
        workerId,
        podcastId: job.id,
        status: job.status,
        hasOriginalKey: Boolean(job.r2_original_key),
        hasMediaPrefix: Boolean(job.r2_media_prefix),
        hasPlaybackKey: Boolean(job.r2_playback_key),
        attempts: job.processing_attempts,
      });
      console.log(`[job ${job.id}] processing started`);
      await processJob(job);
      console.log(`[job ${job.id}] processing function returned`);
    } else {
      const now = Date.now();
      if (!lastIdleLogAt || now - lastIdleLogAt >= idleLogIntervalMs) {
        console.log("[queue] idle; no eligible job", { workerId, pollIntervalMs: pollMs });
        lastIdleLogAt = now;
      }
      const debugPodcastId = process.env.DEBUG_PODCAST_ID;
      if (debugPodcastId) {
        const { data: row, error: rowError } = await supabase.from("podcasts")
          .select("id,status,r2_original_key,r2_media_prefix,r2_playback_key,processing_attempts,processing_worker_id,processing_claimed_at,processing_error")
          .eq("id", debugPodcastId)
          .maybeSingle();
        if (rowError) {
          console.error("[debug] podcast row lookup failed", { message: rowError.message, code: rowError.code });
        } else {
          console.log("[debug] podcast queue state", row || { id: debugPodcastId, exists: false });
        }
      }
    }
  } catch (error) {
    console.error("[queue] poll failed", error);
  } finally {
    active = false;
    if (!stopping) setTimeout(() => void poll(), pollMs).unref();
  }
}
void poll();

if (originalCleanupEnabled) {
  console.log("[original-cleanup] enabled", { retentionDays: 7, intervalHours: 24 });
  void cleanupAgedOriginals();
  const cleanupTimer = setInterval(() => void cleanupAgedOriginals(), originalCleanupIntervalMs);
  cleanupTimer.unref();
} else {
  console.log("[original-cleanup] disabled; set R2_ORIGINAL_CLEANUP_ENABLED=true to enable");
}

async function shutdown() {
  stopping = true;
  server.close();
  const deadline = Date.now() + 30_000;
  while ((active || cleanupActive) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 250));
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
