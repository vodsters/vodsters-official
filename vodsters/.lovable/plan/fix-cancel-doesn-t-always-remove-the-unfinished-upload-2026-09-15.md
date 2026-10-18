# Fix: Cancel doesn't always remove the unfinished upload

## What I found

The cancel machinery itself still works. I tested it against the real video host:

- A pending upload does record its owner correctly, and the delete request returns success.
- Calling the app's own cancel step from the browser deleted the pending entry immediately (the entry became "not found" straight after).

So the delete works when it is reached. The problem is a timing hole in *when* it is reached — and the recent upload changes made that hole easier to hit.

### The hole

When a file is chosen, the app does several things before the transfer object exists: it clears a leftover session, asks the host for an upload slot, saves the session, and loads the transfer library. The entry on the video host is created in the middle of that sequence.

Cancel only remembers an entry to delete if the id has already been stored, and it only marks the attempt as cancelled if a transfer object already exists. If someone cancels during that early window — which now looks like a stalled "Uploading 0%" because the dialog shows bytes and a time estimate, inviting an early cancel — then:

- nothing is deleted (no id recorded yet), and
- the attempt is not marked cancelled, so the rest of the start sequence keeps running after the dialog closed and quietly finishes creating the entry on the host.

Result: a pending entry that nobody ever deletes. Cancelling later, once the transfer is visibly moving, still works — which matches "it worked when I tested it earlier".

Uncertain: I could not drive the full click path in my test browser (it cannot read the length of a synthetic test video, so the dialog rejects it before uploading). The diagnosis above comes from the traced code path plus the live host tests, and I will verify it by reproducing both cancel timings once implemented.

## The fix

In `src/components/vodsters/UploadDialog.tsx` only:

1. Mark the attempt as cancelled whenever cancel runs, not just when a transfer is already in flight.
2. Check that cancelled flag at every point the start sequence resumes after waiting — after asking for the upload slot and before beginning the transfer. If cancelled, delete the entry that was just created and stop, rather than continuing in the background.
3. When deleting on cancel, take the id from memory or, if it isn't there yet, from the saved session — so a cancel can never miss an entry that exists.
4. Keep the saved session until the delete has actually been confirmed. If the delete fails, the session stays, so the return-visit notice can still offer to discard it. Successful cancel clears it as it does today.

Nothing about the transfer protocol, the length check, playback, the return-visit recovery notice, the discard button, or the hourly stale sweep changes. Recovery and discard keep working exactly as they do now: they only ever act on a session that survived, which after a clean cancel there isn't.

## Verification

- Cancel immediately after choosing a file (at 0%), then check the video host: no pending entry.
- Cancel mid-transfer, then check the host: no pending entry.
- Reopen the dialog afterwards: no stale "unfinished upload" notice.
- Abandon a tab mid-upload, reopen: the notice still appears with the file name, and discard still deletes the entry.
