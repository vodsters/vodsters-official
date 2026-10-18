# Fix: signed-in viewers also counted as signed-out viewers

## What is causing it (confirmed in the database)
On the video you reloaded (da3960bf…), your account had already watched it on 20 Sept. At 13:16:38 today a **new view was saved as a signed-out visitor**, and 10 seconds later the same view was saved again as your account (as a history update, not a new view). The total went from 1,112 to 1,113, and that video went from 8 to 9.

The cause is the new autoplay:
- The video now starts playing before the page has finished checking that you're signed in.
- So at that moment the page thinks you're signed out and saves a view under the browser's signed-out ID.
- Before autoplay, you had to press play first, and by then the sign-in check had already finished. So this didn't happen.

What I ruled out:
- **The signed-out ID is not regenerated on each reload.** The same ID shows up on all six of these extra views. After the first extra view on a video, more reloads from that browser are refused, so they add nothing.
- **The admin total is correct.** It is exactly the sum of all videos' counts (1,113 = 1,113 saved views). The video's count went up too. The page probably showed the number it loaded before the view was saved.

Extra views of this kind today: 5, all from your browser, on videos your account had already watched (10:40, 11:52, 11:53, 13:11, 13:16).

## Player double-count check
- The new player counts at most once per video per page load. Autoplay together with the play event, and replays, are all blocked by the same guard.
- A full reload tries again, but the database refuses a second view from the same account or the same signed-out browser.
- So the only real double count is the signed-in vs signed-out mix-up above.

## Fix
1. Record a view only after the page knows whether the viewer is signed in. If playback starts first, wait for that answer, then record the view once under the right identity.
2. After a view is saved, refresh the video's count on the page, so it shows the new number right away.
3. Remove the 5 extra signed-out views from today listed above, and lower those videos' counts by one each. The total goes back to the true number (1,108).
4. Test on the live setup: signed in, reload a video you've already watched several times. Check that no new view is saved and that neither the video count nor the admin total changes. Signed out, check that the first visit counts once and reloads don't.

## Technical details
- `watch.$id.tsx` `recordViewOnce`: return early (without setting the guard) while `useAuth` is still loading. Keep a "pending play" flag, and fire the record when loading finishes. Also invalidate the episode data used by the view counter.
- Cleanup: one data change deletes `podcast_views` rows for visitor `f4322d4b…` created on 2026-10-16 on the 5 listed videos, and decrements `podcasts.views` by 1 for each. The insert trigger only increments, so the count must be decremented by hand.
- No schema changes.
