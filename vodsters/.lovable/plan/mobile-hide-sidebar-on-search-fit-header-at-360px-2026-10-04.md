# Mobile: hide sidebar on search, fit header at 360px

## What changes for people
- The search results page works like Home, Watch, Channel, History and Subscriptions on phones: the sidebar is hidden below 768px and opens only from the menu button at the top left. Results then use the full screen width. Tablet and desktop look the same as now.
- On phones, every header item fits on screen at 360px wide, on every page: menu button, logo, search, About, upload, bell and profile icon. Nothing gets cut off and the page doesn't scroll sideways. Desktop stays as it is.

## Technical details
- `src/routes/search.tsx`: replace `<SideNav open />` with `<ResponsiveSideNav />` and pass `mobileNav={<MobileNavTrigger />}` to TopBar, the same way the other pages do.
- `src/components/vodsters/TopBar.tsx` (mobile-only classes, `sm:`/`md:` values unchanged):
  - Header gets `relative w-full max-w-full overflow-hidden`, with mobile `gap-2 px-2`.
  - The logo is what shrinks: wrapper gets `min-w-0 flex-1 md:flex-none`, the image gets `max-w-full` and a smaller height on phones (`h-7 sm:h-11`), so the logo gets smaller instead of pushing the profile icon off screen.
  - Right-hand group stays `shrink-0`, with mobile gap `gap-0.5`. On phones the About button gets `px-2.5`, and the upload, bell and search buttons get `size-9`.
- Testing with Playwright at 360x800, signed in and signed out, in English and Spanish, on /search?q=..., /watch/:id, /channel/:name and /history: sidebar not visible, `document.documentElement.scrollWidth === 360`, and the profile button's right edge at 360 or less. Also a desktop check at 1280 to confirm nothing changed.
