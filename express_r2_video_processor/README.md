# Vodsters R2 video processor

This standalone Express worker is intended to run on the Hetzner server. It polls Supabase for one queued upload at a time, downloads the private original from `vodsters-originals`, uses FFmpeg/ffprobe to create HLS renditions and a thumbnail, uploads the finished files to `vodsters-media`, and updates the podcast row directly through Supabase. No app callback route is used. The adjacent `scripts/stream_to_r2_videos_migration_tool.js` incrementally copies old Stream MP4s into the same queue.

## Start locally or on Hetzner

1. Apply the web app migration `../vodsters/supabase/migrations/20261019110000_add_r2_processing_queue.sql` to the same Supabase project used by the app.
2. Copy `.env.example` to `.env` and supply the server-side values. Use a Supabase **service role** key here only; never place it in React or expose it through an HTTP response. Scope the R2 key to read/delete originals and list/read/write/delete media.
3. Build and run with Docker: `docker build -t vodsters-r2-processor .` then `docker run --env-file .env -e TMP_DIR=/tmp/vodsters -p 3001:3001 -v /var/lib/vodsters-tmp:/tmp/vodsters vodsters-r2-processor`.
4. Put the health endpoint behind your Hetzner firewall/reverse proxy. `GET /health` is for monitoring; it does not expose credentials.

## Incrementally migrate existing Stream videos

1. Apply `../vodsters/supabase/migrations/20261018153632_add_r2_source_upload_fields.sql` and `../vodsters/supabase/migrations/20261019110000_add_r2_processing_queue.sql` to production first. The first migration is additive and retains the Stream ID/customer-subdomain columns. Keep the old app deployed during the backfill.
2. Add `STREAM_ACCOUNT_ID` and a Cloudflare Stream API token with permission to create/read video downloads to the processor `.env`. From `/Users/claudio/Documents/vodsters/express_r2_video_processor/`, run `npm install`, then `npm run migrate:stream-to-r2` for a read-only dry run, or `npm run migrate:stream-to-r2 -- --execute` to copy videos. Use `--limit=25` to work in small batches.
3. Run the command again whenever you want. It selects only rows with a Stream UID and no R2 source key. Deterministic R2 object keys and an R2 `HEAD` check make interrupted runs safe to resume. It never writes `user_id`, `visibility`, title, or other podcast metadata. Ready videos remain ready and continue playing from Stream while FFmpeg makes the R2 copy.
4. Before cutover, pause uploads, run one final `--execute` pass, and wait for the processor to finish every job. Resolve any rows with `processing_error` and confirm this query returns zero: `SELECT count(*) FROM public.podcasts WHERE cloudflare_uid IS NOT NULL AND r2_playback_key IS NULL;`.
5. Only then apply `../vodsters/supabase/migrations/20261019120000_finalize_stream_to_r2_migration.sql`, deploy the R2 app, and retire Stream. That migration refuses to drop the Stream identifiers if it finds a video without an R2 playback key.

Generating and downloading each Stream MP4 can count as Stream minutes served. The migration tool logs failures and continues to the next video; rerun it after fixing any access or download issue.

Set `R2_PUBLIC_BASE_URL` to the public custom domain serving the media bucket. Configure that domain and bucket CORS for the website origin before publishing videos. The worker writes `master.m3u8` last so the player never sees a playlist pointing to incomplete renditions.

The worker supports up to 1080p, 720p, 360p, and 300p (only heights no larger than the source are generated). The 300p rendition is intentionally included as requested. Transcoding is CPU intensive and needs enough free disk for the downloaded source plus temporary HLS files; use a dedicated mounted volume and monitor both disk and CPU on Hetzner.
