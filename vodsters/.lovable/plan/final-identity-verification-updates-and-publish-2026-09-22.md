# Final identity-verification updates and publish

## What will change

1. **Consent screen**
   - Replace the placeholder explanation with the supplied English wording.
   - Add a faithful Spanish translation.
   - Replace the checkbox text in both languages.
   - Update the recorded consent version to a new dated version so future acceptances are distinguishable from the placeholder copy.

2. **Blocked-face decisions**
   - Treat both Didit signals—`FACE_IN_BLOCKLIST` and `blocked_face`—as an identity ban.
   - Apply the same detection to webhook decisions and missed-webhook recovery checks.

3. **Privacy policy**
   - Add an “Identity verification” section with the supplied details.
   - Show the English or Spanish version according to the site language setting.
   - Update the policy’s “Last updated” date to September 22, 2026.

4. **Checks and release**
   - Verify the consent screen in English and Spanish.
   - Verify the privacy section in English and Spanish.
   - Run focused checks for both blocked-face reason formats.
   - Publish only after all checks pass, then confirm the public privacy page and webhook endpoint respond correctly.

## Technical details

- No upload, playback, verification-attempt, or ban-duration rules will change.
- Existing verification records keep their stored consent version; only new consent uses the bumped version.
- The privacy section will use the existing site-language preference rather than creating a separate language control.
