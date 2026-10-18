# Make the Upload Dialog Responsive on Mobile

## Goal
Resize and reflow `UploadDialog` so the full form — including the Post/Cancel buttons — fits comfortably on a phone viewport without overflowing or clipping.

## What will change (layout/sizing only)

- **Dialog shell**
  - Cap width on small screens to `calc(100vw - 1rem)`; keep `max-w-3xl` on `sm` and up.
  - Add `max-h-[90dvh] overflow-y-auto` so any remaining content stays reachable.
  - Reduce outer/header padding on mobile (`px-4 py-3`) and restore desktop padding (`sm:px-6 sm:py-4`).
  - Shrink the dialog title from `text-xl` to `text-lg` on mobile.

- **File-drop step**
  - Lower `min-h` from `380px` to `280px` on mobile.
  - Shrink the upload icon from `size-32` to `size-24` on mobile.
  - Reduce drop-zone padding and button padding.
  - Keep drag/drop behavior and duration checks exactly as-is.

- **Details step**
  - Reduce inner grid padding/gap on mobile (`px-4 py-4 gap-4`, restore at `sm:`).
  - Make title/description textareas shorter on mobile with responsive height classes (`h-20 sm:h-28`, `h-36 sm:h-48`) so the form stays compact.
  - Shrink the category select from `h-12` to `h-10` on mobile.
  - Shrink the thumbnail upload box from `h-40` to `h-32` on mobile.
  - Reduce section headings from `text-base` to `text-sm` on mobile.

- **Footer / progress bar**
  - Stack the progress info and buttons vertically on mobile (`flex-col`) and side-by-side on `sm:`.
  - Make Post and Cancel buttons full-width on mobile, auto-width on desktop.
  - Let the progress bar fill mobile width (`w-full`) instead of capping at `max-w-xs`.
  - Keep all upload state text and the retrying spinner unchanged.

## What will NOT change
- Upload logic, duration validation, founder bypass, tus/resumable upload, error handling, or state management.
- Colors, tokens, or the existing dark-theme styling.

## Verification
- Open the upload dialog in the preview at a mobile viewport (iPhone SE / 375px width).
- Confirm the dialog fits the screen, all fields and buttons are reachable, and nothing overflows horizontally.
- Confirm the desktop dialog still matches the current layout.
