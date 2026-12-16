# Phonorix AI

Use Node 22 or 24. Run `npm ci` and `npm run dev`. Open http://localhost:3000. No environment variables or database are required.

- `/` contains a sample approval card and an early access form.
- `/demo` runs a simulated scan. A description submitted on the landing page crosses the navigation via session storage and is removed when read.
- `/dashboard` includes the queue, launch drafts, activity, product setup and locked approval setting. Edits and decisions live in page memory. Changing products resets drafts.
- `/auth` opens the demo dashboard without credentials by default.

## Demo boundaries

All posts, authors, scores, rules and times are examples. Activity calculates review totals from current demo decisions. Per-post engagement uses — for unavailable data. Dashboard intent is a three-signal text check explained below the queue. The dashboard uses the Vercel AI SDK to stream prewritten replies locally after product changes. The Muse demo reveals its own example replies with the original timing. No model requests, live scans, posting, DMs, email collection or billing occur. Approval only changes the displayed state. LinkedIn always requires manual sharing.

## Optional Google login

Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local or Vercel and rebuild. Use only the public project URL and anonymous key. Enable Google in Supabase Auth, register the supplied Supabase callback in Google and allow the exact app origin plus /auth/callback in Supabase redirect settings. Google authentication is real when configured. The dashboard remains public and demo-only.

schema.sql is a design for a fresh Supabase database with pgvector, row-level security and Realtime publication. It is not run by the app. It grants owner reads through RLS, with no client writes or waitlist reads. Populate public.users from a trusted service before creating products.

## Scanner integration

lib/scanner/index.ts returns one example per platform in platforms order. To connect a permitted read-only provider, call it server-side, validate results and map them to the fields returned by scan. Update Workspace to await that endpoint, handle empty/error states and key multiple results by stable source ID. Keep credentials server-only. Keep draft generation separate from publishing and require fresh approval after edits.

## Checks and deployment

Run `npm run lint`, `npm run typecheck`, `npm run build`, then `npm start`. With that server running, `node check.mjs` runs a Chromium smoke test at widths from 320px to 1440px against the unconfigured demo. Set CHROMIUM to your executable path if different from /usr/bin/chromium.

Import the project root on Vercel using the Next.js preset and default build settings.

## Muse templates

The landing and demo pages render trusted, checked-in HTML from components/muse at build time. Never interpolate visitor input into these files. Their styles live in app/landing.css and app/demo/demo.css. Their local interactions live in public/landing.js and public/demo.js. Both pages use the trimmed lockup from the owner’s Muse demo and locally served Geist fonts. The landing page reflects the Muse launch roadmap, including X coming soon. The demo and dashboard simulate Reddit, X and LinkedIn.
