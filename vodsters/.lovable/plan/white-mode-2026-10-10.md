# White mode

## Goal
Add a device-saved, default-off White mode from the account menu. It changes the site interface to white surfaces and dark text while leaving videos, thumbnails, and avatars in their original colors. White mode uses the attached black Vodsters logo; dark mode keeps the current white logo.

## Changes
1. **Add the account-menu control**
   - Add a “White mode” row immediately above “Language” in both the signed-in and signed-out account menus.
   - Use the existing switch control with visible ON/OFF text and an accessible label.
   - Add matching English and Spanish wording.

2. **Remember and apply the preference**
   - Store the choice only on the current device, with OFF used when no choice has been saved.
   - Apply the saved choice across navigation and reloads.
   - Read and apply the saved mode before the page is painted to avoid a dark flash when White mode is already ON.

3. **Create the light color set**
   - Add a complete light version of the existing shared interface colors: white page and menu backgrounds, black/dark text, visible borders, controls, icons, buttons, dialogs, side navigation, and muted text.
   - Keep the existing orange brand color and current dark theme unchanged when White mode is OFF.
   - Change interface color roles only; do not use inversion or color filters on images, thumbnails, video, avatars, badges, or either logo.
   - Add the attached black Vodsters logo as a site asset and show it only in White mode. Keep the current white logo in dark mode.
   - Preserve intentional dark overlays such as video duration labels and modal backdrops where they are needed for readability.

4. **Verify the result**
   - Check the account menu and switch in English and Spanish, signed in and signed out.
   - Check Home, Search, Watch, Channel, History, dialogs, and the mobile menu in both modes.
   - Verify at desktop and 360px mobile widths that text, icons, buttons, the correct logo, and controls remain visible, media colors are unchanged, there is no horizontal overflow, and the saved choice survives reloads and page changes.

## Technical details
- Add a small shared theme context so every account menu reflects the same device preference.
- Toggle a theme marker on the document root and define the White mode overrides in the global semantic color tokens, allowing existing pages to switch without page-by-page styling changes.
- Add a small pre-paint bootstrap in the root document head to restore White mode before rendering.
- No database, account, upload, KYC, or other feature behavior changes.
