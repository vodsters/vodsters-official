# Abandoned uploads and upload progress feedback

## What I found

**Closing the tab signals nothing.** The dialog only asks the video host to delete the half-uploaded entry from the explicit Cancel path (and from a permanent failure). Closing the tab or navigating away runs no cleanup, so the entry stays "Pending Upload" forever. There is no warning before leaving either — I searched the whole app and there is no unload confirmation anywhere.

**No cleanup ever runs.** A cleanup endpoint already exists (`src/routes/api/public/sweep-uploads.ts`, deletes pending entries older than 24 hours), but nothing calls it: the scheduler extension is not installed in this project and no scheduled job exists. So it has never swept anything. That is the direct cause of the two-hour-old entry surviving.

**Uploads are resumable, but only if the same file is re-picked.** Uploads go straight to the video host in chunks over the resumable protocol, and the session (upload URL + video id) is saved in the browser for 24 hours. After a tab close the file itself is gone — the browser cannot re-read it without the user choosing it again. If they pick the exact same file, the upload continues from where it stopped and reuses the same entry (the UI says "Continuing upload"). If they pick anything else, a brand-new entry is created and the old one is orphaned. Today nothing tells the user any of this.

**Progress shows only a percentage.** No time estimate, no MB counter.

## Fixes

### 1. Time remaining and MB counter
Track upload speed from the byte-progress callback using an exponentially smoothed average (weighted blend of recent samples), so the estimate moves gently instead of jumping. Line under the bar becomes: `Uploading 3% · 21.4 MB of 589 MB · about 37 minutes left`. For the first few seconds, and whenever the connection is retrying, show "calculating time left" instead of a number. Round sensibly (seconds under a minute, minutes under an hour, then hours and minutes).

### 2. Warning before leaving mid-upload
While bytes are still sending, register a browser confirmation on page unload. The browser shows its own generic wording (it does not allow custom text), so the dialog will also carry a visible warning line: "Keep this tab open — closing it will stop the upload." Removed as soon as the upload finishes, fails or is cancelled.

### 3. Stale cleanup that runs
First step, before any code: inspect the pending entry currently sitting in the video host, note its last-modified timestamp, then compare it again after a chunk lands to confirm the timestamp actually advances with received data. I will report which rule I ended up with:

- If it advances: expire entries with **no activity for 6 hours**, plus a hard 48-hour cap on entries that never received a single byte.
- If it does not advance: fall back to **created more than 12 hours ago** (today's rule is 24 hours).

Then install the scheduler and register an hourly call to the existing cleanup endpoint, which currently never runs.

Trade-off: with the activity rule, a genuinely slow upload keeps touching the entry as chunks land, so it is never killed mid-transfer — a 589 MB file on 2.2 Mbps only needs ~35 minutes, and even a 5 GB file stays safe while data flows. Six hours of complete silence means the tab is gone. A shorter window (1-2 hours) cleans up faster but could delete an upload someone paused overnight; longer leaves clutter. The 12-hour fallback is blunter — it is time-since-start, not silence — which is why it needs a wider margin so a long slow upload is never cut off.

### 4. Recovery for the returning uploader
When someone opens the upload dialog and a saved session from a previous visit exists, show a recovery notice at the top of the file-picker step, worded so the same-file requirement is unmistakable:

> Your last upload didn't finish. To continue where it stopped, choose **the exact same video file** again — any other file starts a new upload from 0%. Or discard the unfinished upload.

The saved file's name is shown in the notice so they know which one to pick. "Discard" deletes the incomplete entry from the video host and clears the saved session. If they pick a different file, the stale entry is deleted before the new upload starts, instead of being orphaned, and the dialog says plainly that this is a new upload rather than a continuation.


## Files touched

- `src/components/vodsters/UploadDialog.tsx` — speed/ETA tracking, MB counter, unload warning, keep-tab-open line, recovery notice.
- `src/lib/upload-session.ts` — expose the saved session without needing a file (for the recovery notice) and a helper to discard it.
- `src/lib/format.ts` — formatters for byte sizes and "time left".
- `src/lib/cloudflare-stream.server.ts` — new staleness rule in `sweepStalePendingUploads` (activity-based, or the 12-hour fallback).
- `src/routes/api/public/sweep-uploads.ts` — pass the new thresholds.
- `src/lib/i18n.tsx` — new EN/ES strings.
- One database migration — install the scheduler and register the hourly job.

Upload, playback and verification logic stay as they are.

## Uncertain

- Which staleness rule applies depends on the check against the real pending entry described above; I will confirm the outcome to you.

- Whether the host itself eventually expires pending uploads on its own is undocumented in what I can check; our own sweep should not rely on it.
- Browsers only show the unload confirmation if the user has interacted with the page (they always will have here, since they picked a file), and mobile browsers may skip it when the app is backgrounded rather than closed. It reduces accidental loss; it cannot prevent it.
- Time-left estimates are inherently rough on unstable mobile connections; smoothing helps but the number will still move.
