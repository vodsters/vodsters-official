# Vodsters

Vodsters is a video podcast platform. Users can browse and watch videos, manage channels and subscriptions, and upload content. The application uses Supabase for authentication and data, Cloudflare Stream for video uploads and playback, and Didit for identity verification before uploads.

## Development

Requirements: Node.js and npm.

```sh
npm install
npm run dev
```

The development command runs the TypeScript check before starting the local server. Other available commands:

```sh
npm run build
npm run preview
npm run lint
```

## Environment

Create a local `.env` file in the project root. Keep secrets out of source control. Values must come from the corresponding project accounts; do not use production credentials for local development unless intended.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL, used by server code |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key, used by client and server code |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for trusted administrative operations; never expose to the browser |
| `VITE_SUPABASE_URL` | Supabase project URL embedded in the browser build |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key embedded in the browser build |
| `DIDIT_API_KEY` | Server-side key used to create and check verification sessions |
| `DIDIT_WORKFLOW_ID` | Identity-verification workflow identifier |
| `DIDIT_WEBHOOK_SECRET` | Secret used to validate Didit webhook requests |
| `DIDIT_ENVIRONMENT` | Webhook environment label; defaults to `live` |
| `CLOUDFLARE_ACCOUNT_ID` | Account used for video uploads and playback |
| `CLOUDFLARE_STREAM_API_TOKEN` | Server-side token for video operations |
| `DISCORD_WEBHOOK_URL` | Optional destination for new-video announcements |

The app currently requires identity verification for uploads. The `KYC_ENABLED` switch is in `src/lib/kyc-config.ts`. When verification is enabled, configure the Didit variables above. For local end-to-end verification, Didit must be able to reach the webhook endpoint through a public development tunnel; a local-only address cannot receive webhook requests.

Google sign-in is handled by Supabase Auth. Enable Google as an Auth provider in the Supabase project and allow the local app origin in its redirect URL settings. The local callback is the origin used by the app, commonly `http://localhost:5173`.

## Data and migrations

Database migrations are maintained in `supabase/migrations` and `drizzle/migrations`. Apply the migrations to the Supabase project before running features that depend on their tables, policies, or functions.

## Application structure

- `src/routes` — pages and server API routes
- `src/components/vodsters` — product interface components
- `src/integrations/supabase` — Supabase clients and authentication middleware
- `src/lib` — server functions and application services
- `supabase/migrations` — Supabase database migrations
- `drizzle/migrations` — additional SQL migrations
