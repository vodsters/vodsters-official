# Rebrand: podcasts → videos, plus YouTube-style categories

Text, labels and the category list only. Uploading, resumable upload, processing, playback and verification are untouched.

## 1. Wording you asked for by name

| Where | Now | Becomes |
| --- | --- | --- |
| Your videos page heading + browser tab | "Your podcasts" | "Your videos" |
| Upload dialog title | "Upload podcast" | "Upload video" |
| Table column on that page | "Podcast" | "Video" |
| Left sidebar section | "My Podcasters" | "Subscriptions" |
| Profile menu (top right) | "Your podcasts" | "My videos" |

## 2. Every other place I found

Home page
- "There are no podcasts in this category yet." → "…no videos in this category yet."
- "No podcasts yet" → "No videos yet"
- "Upload a podcast" button → "Upload a video"
- Load error "Failed to load podcasts" → "Failed to load videos"
- Page description text (search/social preview) reworded to videos and creators

Your videos page
- "Sign in to see the podcasts you have uploaded." → "…the videos you have uploaded."
- "Loading your podcasts…" → "Loading your videos…"
- "You have not uploaded any podcasts yet." → "…any videos yet."
- "Upload your first podcast" → "Upload your first video"
- Confirmations: "Podcast deleted" → "Video deleted", "Could not delete the podcast" → "…the video"

Upload dialog
- "Podcast posted" → "Video posted"
- "Could not save the podcast" → "Could not save the video"

Edit dialog
- "Podcast updated" → "Video updated"
- "Could not update the podcast" → "Could not update the video"

Watch page
- "This podcast could not be loaded." → "This video could not be loaded."
- "This podcast does not exist." → "This video does not exist."

Channel page
- Section heading "Podcasts" → "Videos"
- "This creator hasn't published any public podcasts yet." → "…any public videos yet."
- Page description "Watch video podcasts from X" → "Watch videos from X"

Search page
- Search box label "Search podcasts and channels" → "Search videos and channels"
- Empty state "Use the search bar above to find podcasts and channels." → "…find videos and channels."
- Page description reworded to videos and creators

History page
- "Podcasts you play will show up here…" → "Videos you play will show up here…"
- Page descriptions reworded to videos

Top bar "about" panel
- "a home built for video podcasters" → "a home built for video creators"
- "help podcasters get discovered" → "help creators get discovered"
- "grow as a podcaster" → "grow as a creator"
- "where podcasters can have their own space" → "where creators can have their own space"

Founding Creator popup
- "the podcasting community" → "the creator community"

Site-wide description (tab/social preview, install app info)
- "Vodsters — the home for video podcasts." → "Vodsters — the home for long-form videos."

Upload length notice
- "Vodsters is for long-form podcasts." → "Vodsters is for long-form videos."

Legal pages
- Terms description "our video podcast platform" → "our long-form video platform". Body clauses already say "video" and stay as they are.

Address change (you approved)
- The page moves from /your-podcasts to /your-videos, and every link/redirect to it is updated in the same pass.

Not changed: sample demo titles that genuinely contain the word Podcast as part of a show name (e.g. "Lex Fridman Podcast" in the placeholder data), and internal database/field names, which are invisible to users.

## 3. Categories

Explore sidebar and the upload/edit category dropdown both switch to exactly:

Film & Animation, Autos & Vehicles, Music, Pets & Animals, Sports, Travel & Events, Gaming, People & Blogs, Comedy, Entertainment, News & Politics, Howto & Style, Education, Science & Technology, Nonprofits & Activism

Your two existing videos use categories that disappear, so I will re-file them as agreed: Health & Fitness → People & Blogs, History → Education. They then show up under the new Explore list.

## Technical notes

- `src/lib/categories.ts`: replace `PODCAST_CATEGORIES` contents with the 15 new values (exported name kept, or renamed to `VIDEO_CATEGORIES` with imports updated in `UploadDialog.tsx`, `EditPodcastDialog.tsx`, `SideNav.tsx`).
- Route rename: `src/routes/your-podcasts.tsx` → `src/routes/your-videos.tsx` with `createFileRoute("/your-videos")`; update `to: "/your-videos"` in `index.tsx`, `search.tsx`, `history.tsx`, `watch.$id.tsx`, `channel.$name.tsx`, `admin.tsx`, `TopBar.tsx`.
- Label edits in `SideNav.tsx`, `TopBar.tsx`, `UploadDialog.tsx`, `EditPodcastDialog.tsx`, `your-videos.tsx`, `index.tsx`, `watch.$id.tsx`, `channel.$name.tsx`, `search.tsx`, `history.tsx`, `FoundingCreatorModal.tsx`, `upload-rules.ts`, `terms.tsx`, `__root.tsx`, `public/manifest.webmanifest`, comment header in `styles.css`.
- One data-only UPDATE on `podcasts.category` for the two rows; no schema change.
- No changes to `cloudflare-stream.server.ts`, `stream.functions.ts`, upload/resume logic, or player code.
