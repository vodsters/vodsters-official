# Vodsters

Vodsters is a video podcast platform built with TanStack Start, React, and Supabase.

## Development

Requirements: Node.js and npm.

```sh
npm install
npm run dev
```

## Build

```sh
npm run build
npm run preview
```

The production build targets Cloudflare through Nitro. Configure Supabase and other service credentials in the deployment environment; see the application code for the required variable names.

## Deploy to Cloudflare Workers

In Workers Builds, use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. The Wrangler config points to Nitro's Worker entrypoint in `dist/server` and serves static files from `dist/client`.

## Database migrations

Use the Supabase CLI and keep schema migrations in `supabase/migrations`:

```sh
supabase link --project-ref <project-ref> # one time per local checkout
supabase db pull --linked                # capture the linked database's current schema
supabase db diff --linked -f <change-name> # save later schema differences as a migration
```

Review generated SQL before applying it. `supabase db diff --linked` without `-f` prints the SQL to the terminal instead of creating a migration file.
