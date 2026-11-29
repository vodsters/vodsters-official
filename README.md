# Vodsters

Vodsters is a video podcast platform built to give creators a place to publish long-form video, build a channel, and connect with subscribers outside the feeds of major social networks. The project explored what it takes to build that experience end to end: creator uploads, video processing and delivery, discovery, and audience features.

## Architecture

- **Web app:** React, TypeScript, and TanStack Start provide the responsive product UI and server-side functions. Supabase Auth and Postgres handle accounts and application data, with row-level security protecting user-owned content.
- **Creator uploads:** After account and identity checks, the browser uploads large source videos directly to a private Cloudflare R2 bucket using resumable multipart uploads. The app server authorizes and signs upload parts instead of proxying multi-gigabyte files through the web server.
- **Video processing:** A separate Node.js worker claims jobs from a Supabase queue, downloads the source, probes it with `ffprobe`, and uses FFmpeg to create HLS renditions, a master playlist, and a thumbnail. It uploads the finished assets to a separate R2 media bucket and records their keys and playback state in Postgres.
- **Playback:** The player uses HLS.js in browsers that need it and native HLS where available. HLS splits video into segments and offers multiple renditions, allowing playback quality to adapt to the viewer’s connection. Keeping processing separate from the web app also isolates CPU- and storage-intensive work from normal requests.
- **Trust and community:** Didit identity verification gates uploads. Channels, subscriptions, comments, reactions, viewing history, and moderation tools support the creator and audience experience.

## Why R2 and HLS

The media pipeline was designed to handle large uploads without routing video bytes through the application server. Private originals and public playback assets live in separate buckets, while a background worker owns transcoding and publishes the HLS master playlist after its renditions are ready. This separation gives the platform control over its encoding profiles, storage layout, and delivery workflow, and lets the app remain responsive while long videos are processed.

## Project status

Development is currently paused. We could not fund the promotion and ongoing operations needed to grow a two-sided creator platform, and the fundraising outlook was not strong enough to support the scale required to compete with established networks. Rapid changes in AI and the broader technology landscape also shifted the environment in which we were building. The project was built to explore a more creator-centered home for video podcasts; its pause reflects the resources and market conditions required to sustain it, not a lack of belief in that goal.

## Tech stack

React · TypeScript · TanStack Start · Supabase · Cloudflare R2 · Node.js · Express · FFmpeg · HLS.js · Capacitor

## Local development

The web app lives in `webapp/`; the video worker lives in `express_r2_video_processor/`. Each directory has its own README and environment setup. Keep credentials in local environment files and out of version control.

## Project preview

[Watch the Vodsters product demo](https://github.com/user-attachments/assets/4ddb7dfa-f348-4cb0-8710-83635ef67b71)
