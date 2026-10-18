# Retention: weekly active users + signup cohorts (admin)

## What we already store (logged-in users, with timestamps)

| Activity | Stored today | Backfill possible? |
|---|---|---|
| Watched a video | 262 logged-in views since Sep 3 | Partly: only the first watch per video (created_at) and the latest rewatch (last_watched_at). Rewatches in between are lost. |
| Commented | 127 comments since Sep 6 | Yes, fully |
| Uploaded | 57 videos since Sep 3 | Yes, fully |
| Subscribed | 87 subscriptions since Aug 29 | Yes (unsubscribes delete the row, so those are lost) |
| Liked/disliked | 124 votes since Sep 3 | Yes (first vote date + last change) |
| Signed up | 139 users since Aug 28 | Yes (signup date) |
| Logged in | Only each user's most recent sign-in | No history; login log is empty |

So past weeks can be filled in reasonably well from views, comments, uploads, subscriptions and votes. Logins count only going forward.

## What to build

1. **Activity log going forward**: a new admin-only table recording one row per user per day they were active (logged in or returned with a session, watched, commented, uploaded, subscribed, voted). Logged-out visitors are never recorded. Recorded by the server when these actions happen, plus a once-a-day "active" ping when a signed-in user opens the site (covers logins and returning sessions).
2. **New "Retention" tab** in the admin, showing weekly active users: distinct logged-in users active per week (Monday start), from the first week with data, combining the new log with the historical data above.
3. **Cohort table** on the same tab: rows = signup week, with group size; columns = week 1, 2, 3... after signup; each cell = % of that group active in that week. Current in-progress week marked as partial.

## Notes
- Excluded from every number (weekly active users, cohort sizes and percentages): santyofff@gmail.com, santyoffcontacto@gmail.com, santyoffcontacto5@gmail.com, gioudycontact@gmail.com.
- Past weeks are an estimate (logins and repeat rewatches missing), so the table will label weeks before the log starts as "estimated".
- Admin-only, English, like the rest of the dashboard. Nothing else changes.

## Technical details
- Table `user_activity_days (user_id, day date, primary key(user_id, day))`, RLS on, admin-only SELECT, service_role writes; inserts via `on conflict do nothing`.
- Log from recordView, comment create, podcast save, subscribe, vote server functions, plus a `pingActive` authenticated server fn called once per day per browser from the root.
- `adminRetention` server fn (assertAdmin): unions activity days with historical timestamps (podcast_views.created_at/last_watched_at, comments, podcasts, subscriptions, votes created_at/updated_at), buckets to ISO weeks, returns WAU series and cohort matrix from auth.users.created_at.
