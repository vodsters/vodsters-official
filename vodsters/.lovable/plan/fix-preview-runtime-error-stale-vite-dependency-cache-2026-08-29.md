# Fix preview runtime error: stale Vite dependency cache

## Problem

The preview crashes with `Uncaught TypeError: Cannot read properties of null (reading 'use')` originating inside TanStack Router's `useAwaited`. The stack trace shows React (`react.js?v=c7d4452f`) and React-DOM (`react-dom_client.js?v=306977d9`) loading from two different pre-bundled dependency versions, so hooks resolve against a null dispatcher. No project source file uses `Await`/`useAwaited` — the cause is a stale/corrupted Vite optimize-deps cache, not app code.

## Fix

1. Delete `node_modules/.vite` (the pre-bundled dependency cache).
2. Restart the Vite dev server so dependencies are re-bundled into one consistent set.
3. Verify the preview loads cleanly: home page renders, no console errors.

No source code changes are required.

## Note: custom Google OAuth ("Vodsters" branding)

No code changes are needed for that request — it is configuration in Google Cloud Console plus entering the Client ID/Secret in Lovable Cloud → Users → Auth Settings → Google. The step-by-step guide was provided in chat.
