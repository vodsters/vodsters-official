# Monthly signup cohorts table (admin Retention tab)

## What changes
- The current weekly signup cohorts table is replaced by a **monthly** table. There is no toggle and no weekly cohort view.
- One row per signup month, with the oldest at the top and the newest at the bottom.
- Columns: Month, Users (signups that month), Month 0, Month 1, Month 2, ...
- Month 0 is the % of the group active in their signup month. Month 1 is the % active in the next calendar month, and so on.
- Cells appear only for months that have started, so the table forms a staircase.
- The current month's % is shown in grey with "(in progress)".
- Numbers are plain, with no colours.
- One line under the table: "Active = a signed-in user who watched, commented, uploaded, subscribed, liked/disliked, or visited the site while signed in. Owner/test accounts are excluded."
- Same "active" definition and same four excluded accounts as the weekly active users table. The weekly active users table stays as it is.

## Technical details
- `adminRetention` (src/lib/retention.functions.ts): build a month -> active users map (UTC calendar months) from the same activity sources. Replace `cohorts` with a monthly shape `{ month, size, cells: { pct, partial }[] }`, starting at offset 0, oldest first, with the current month's cell flagged `partial`.
- admin.tsx `RetentionSection`: render the new table with the Month 0.. headers, grey muted text plus "(in progress)" for partial cells, and the explanation line in small muted text below it.
