# Add Umami analytics script to the document head

## Goal
Inject the Umami analytics script into the `<head>` of every page, immediately before `</head>`.

## Current state
- The project is TanStack Start; there is no `index.html`.
- The root route `src/routes/__root.tsx` already defines `head()` and returns a `scripts` array (currently only the Reddit pixel inline script).
- TanStack Router renders `scripts` inside `<head>`, so appending the Umami entry there places it just before other head-closing content.

## Change
In `src/routes/__root.tsx`, add a second entry to the `scripts` array returned by `head()`:

```tsx
{
  src: "https://cloud.umami.is/script.js",
  defer: true,
  "data-website-id": "6d9dcae7-15a2-414a-a352-0766feffcf04",
}
```

Keep the existing Reddit pixel script unchanged.

## Verification
- Run a type check (`bunx tsgo --noEmit`) to confirm the `scripts` entry type is valid.
- Inspect the rendered page source in the preview to confirm the `<script defer src="..." data-website-id="..."></script>` tag appears in `<head>`.

## Scope
No other files or behavior change.
