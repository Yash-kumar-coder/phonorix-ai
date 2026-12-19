# Phonorix AI

Use Node 22 or 24. Run `npm ci` and `npm run dev`. Open http://localhost:3000. No environment variables or database are required.

| Route | Purpose |
| --- | --- |
| `/`, `/demo` | Product overview and interactive demo with an owner-supplied video |
| `/pricing`, `/privacy`, `/terms` | Beta pricing, privacy and terms |
| `/login`, `/signup`, `/forgot-password` | Validated account form previews |
| `/onboarding` | Optional three-step demo setup |
| `/dashboard` | Approval Replies, founder post drafts, Activity, Product and Settings |
| `/auth` | Legacy redirect to login |
| `/sitemap.xml`, `/robots.txt` | Public discovery and crawl guidance |
| Unknown URL | Branded HTTP 404 |

## Demo boundaries

All posts, authors, scores, rules and times are examples. Activity calculates review totals from current demo decisions. Per-post engagement uses — for unavailable data. Dashboard intent is a three-signal text check explained below Approval Replies. Demo setup passes product description and platform choices once through session storage to the workspace. Decisions reset when the page reloads. The dashboard uses the Vercel AI SDK to stream prewritten replies locally after product changes. The Muse demo reveals its own example replies with the original timing. No model requests, live scans, posting, DMs, email collection or billing occur. Approval only changes the displayed state. LinkedIn always requires manual sharing.

## Supabase integration pending

Account forms validate locally. They do not send credentials or create accounts. The account submit and Google button in `components/account-form.tsx` are the frontend integration points. Connect them in the backend phase to Supabase sign-in, sign-up, password recovery and OAuth. Enforce terms on signup server-side. Add verified sessions and route protection before putting real data in the dashboard.

The existing OAuth callback is reserved for the integration. In that phase configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` using the public project URL and key, configure the Google provider and allow the exact deployment origin plus `/auth/callback`. Keep service credentials server-only. No environment variables are needed for the current frontend.

schema.sql is a design for a fresh Supabase database with pgvector, row-level security and Realtime publication. It is not run by the app. It grants owner reads through RLS, with no client writes. Populate public.users from a trusted service before creating products.

## Scanner integration

lib/scanner/index.ts returns one example per platform in platforms order. To connect a permitted read-only provider, call it server-side, validate results and map them to the fields returned by scan. Update Workspace to await that endpoint, handle empty/error states and key multiple results by stable source ID. Keep credentials server-only. Keep draft generation separate from publishing and require fresh approval after edits.

## Checks and deployment

Run `npm run lint`, `npm run typecheck`, `npm run build`, then `npm start`. With that server running, `node check.mjs` runs a Chromium smoke test at widths from 320px to 1440px against the unconfigured demo. Set CHROMIUM to your executable path if different from /usr/bin/chromium.

Import the project root on Vercel using the Next.js preset and default build settings.

## Muse templates

The landing and demo pages render trusted, checked-in HTML from components/muse at build time. Never interpolate visitor input into these files. Their styles live in app/landing.css and app/demo/demo.css. Their local interactions live in public/landing.js and public/demo.js. Both pages use the trimmed lockup from the owner’s Muse demo and locally served Geist fonts. Only Reddit and LinkedIn are supported. LinkedIn is assisted. X, Indie Hackers and Product Hunt are marked Coming soon.
