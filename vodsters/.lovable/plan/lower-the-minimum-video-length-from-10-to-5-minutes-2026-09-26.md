# Lower the minimum video length from 10 to 5 minutes

## Where the rule exists today

1. **The rule itself** — one shared setting (600 seconds), used by both checks below.
2. **Browser check** — the upload box reads the file's length and blocks anything under the minimum before sending.
3. **Server check** — on Post, the video's final length from Cloudflare is checked; if too short, the video is deleted and the post rejected. The owner account stays exempt.
4. **Error messages** — "Videos must be at least 10 minutes long. Vodsters is for long-form videos." in three places: the server's message, the English upload text, and the Spanish one ("Los videos deben durar al menos 10 minutos…").

**No 10-minute mention found in** the "What is Vodsters?" modal, the Terms of Use, the privacy policy, or any rules page. They only say "long-form", which still fits 5 minutes, so they stay as they are.

## Changes

1. Change the shared setting from 600 to 300 seconds. This updates the browser and server checks together.
2. Update the error message in all three places:
   - EN: "Videos must be at least 5 minutes long. Vodsters is for long-form videos."
   - ES: "Los videos deben durar al menos 5 minutos. Vodsters es para videos de formato largo."
3. Nothing else changes: the owner exemption, the 6-hour maximum, the verification gate, and videos already posted all stay the same.

## Check
- Type-check the code, and confirm no "10 minutes" or "10 minutos" text is left.
