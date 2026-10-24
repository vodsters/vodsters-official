# Capacitor feed proof of concept

This branch's `/` page is a small mobile preview: public videos, category filters, and in-place video playback. It intentionally has no sign-in, upload, channel, or watch pages.

## Important architecture note

The app is TanStack Start and uses server functions to fetch the public feed and playback URLs. Its `dist/client` output is not a complete standalone app bundle, so this Capacitor preview loads a deployed web preview. The server functions continue to run on that deployment. Do not point the native shell at production while the branch-specific page is still being reviewed.

## Point the native shell at a deployed preview

After this branch has a reachable HTTPS preview deployment, sync the native projects with its origin:

```sh
cd webapp
CAPACITOR_SERVER_URL="https://YOUR-BRANCH-PREVIEW-URL" npm run cap:sync
```

Then open the project in Xcode or Android Studio:

```sh
npm run cap:open:ios
npm run cap:open:android
```

`CAPACITOR_SERVER_URL` is read when Capacitor syncs. Set it again when syncing after a change to the preview URL. If it is omitted, the shell displays the local setup message instead of loading Vodsters.

The native projects are in `ios/` and `android/`. Video playback still depends on the preview site's R2 playback URLs and the R2 bucket's CORS configuration allowing the preview origin.
