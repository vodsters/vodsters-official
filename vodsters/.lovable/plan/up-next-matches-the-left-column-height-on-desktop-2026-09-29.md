# "Up next" matches the left column height on desktop

## What will change
- **Desktop (wide screens, where "Up next" sits beside the video):** no more endless scrolling. "Up next" shows only as many full rows of videos as fit next to the left column (video, title, description, comments), so both columns end at about the same height.
- It grows by itself: when comments finish loading, when someone posts a comment or reply, when "more" on the description is opened, or when the window is resized, extra rows appear (or rows are removed if the left side gets shorter). Only full rows are shown, never a half row.
- If the left column is taller than all the videos combined, every other video is shown and it simply stops.
- Random order stays exactly as now (new order per video opened, same order on Back). The current video is never included.
- **Mobile and tablet (where "Up next" is below the comments):** infinite scroll stays exactly as it is now.

## Technical details
- `src/routes/watch.$id.tsx` only.
- A `ResizeObserver` watches the left `<section>` and the "Up next" grid; a `matchMedia("(min-width: 1280px)")` check (the existing `xl` breakpoint where the columns sit side by side) switches between desktop mode and infinite-scroll mode.
- Desktop mode: row height = first card height + grid row gap; columns = the grid's computed column count; rows = floor((left height − heading height + gap) / row height), minimum 1; visible = rows × columns.
- If visible exceeds what's loaded, fetch the next 24 from the same seeded list until enough are loaded or the list ends; the scroll sentinel is disabled in desktop mode, so nothing else loads on scroll.
- Before the first measurement (server render) the first page shows as today, then trims after measurement; no change to the server, the random order, or any other page.
