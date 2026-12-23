# Phonorix AI

Use Node 22 or 24. Run `npm ci` and `npm run dev`. Open http://localhost:3000. Public demos run without configuration. Account access requires the Supabase setup below.

| Route | Purpose |
| --- | --- |
| `/`, `/demo` | Product overview and interactive demo with an owner-supplied video |
| `/privacy`, `/terms` | Privacy and terms |
| `/login`, `/forgot-password` | Email login, signup and password recovery via `/update-password` (`/signup` redirects to `/login`) |
| `/dashboard` | Session-protected Approval Replies, Activity, Product and Settings |
| `/auth` | Legacy redirect to login |
| `/sitemap.xml`, `/robots.txt` | Public discovery and crawl guidance |
| Unknown URL | Branded HTTP 404 |

## Demo boundaries

All posts, authors, scores, rules and times are examples. Activity calculates review totals from current demo decisions. Per-post engagement uses — for unavailable data. Dashboard intent is a three-signal text check explained below Approval Replies. Decisions reset when the page reloads. The dashboard uses the Vercel AI SDK to stream prewritten replies locally after product changes. The Muse demo reveals its own example replies with the original timing. No model requests, live scans, posting, DMs or billing occur. Approval only changes the displayed state. LinkedIn always requires manual sharing.

## Supabase setup

1. In the Mumbai project, review legacy dependencies and auth triggers first. The SQL editor query below lists custom signup triggers. If a DocSetly trigger still writes the old profile schema, remove or adapt that specific trigger after review before migrating.
   ```sql
   select tgname, pg_get_triggerdef(oid), pg_get_functiondef(tgfoid)
   from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;
   ```
2. Run [the entire migration](supabase/migrations/20261219000100_phonorix.sql) once in SQL Editor. It replaces empty public.devices, licences and profiles, aborting on data or unresolved dependencies. Auth users are preserved and backfilled. One product row per account, including platform choices. Owner-only RLS and composite foreign keys isolate records. Opportunities, drafts and activity are read-only for authenticated clients.
3. In local .env.local and in Vercel project settings set the following two public variables. Copy the publishable key from Supabase Project Settings → API Keys. Never use a secret or service role key. Redeploy after setting the values.
   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://wqgypynjdwkwjahvoovs.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your publishable key>
   ```
4. Enable Email in Auth → Providers and enable email confirmation. Set Site URL to https://phonorix-ai.vercel.app and allow these exact redirect URLs, including the recovery query. Use the default email templates with ConfirmationURL. Open confirmation and reset links in the browser that requested them so PKCE can read the verifier.
   - https://phonorix-ai.vercel.app/auth/callback
   - https://phonorix-ai.vercel.app/auth/callback?recovery=1
   - http://localhost:3000/auth/callback
   - http://localhost:3000/auth/callback?recovery=1
5. Verify signup, email confirmation, Product save and reload, Settings → Log out, login and Forgot password → /update-password. Google sign-in is unavailable pending OAuth setup. The public /demo uses local example data. Review decisions and metrics remain demo-only.

## Scanner integration

lib/scanner/index.ts returns one example per platform in platforms order. To connect a permitted read-only provider, call it server-side, validate results and map them to the fields returned by scan. Update Workspace to await that endpoint, handle empty/error states and key multiple results by stable source ID. Keep credentials server-only. Keep draft generation separate from publishing and require fresh approval after edits.

## Checks and deployment

Run `npm run lint`, `npm run typecheck`, `npm run build`, then `npm start`. With that server running, `node check.mjs` runs a Chromium smoke test at widths from 320px to 1440px against the unconfigured demo. Set CHROMIUM to your executable path if different from /usr/bin/chromium.

Import the project root on Vercel using the Next.js preset and default build settings.

## Muse templates

The landing and demo pages render trusted, checked-in HTML from components/muse at build time. Never interpolate visitor input into these files. Their styles live in app/landing.css and app/demo/demo.css. Their local interactions live in public/landing.js and public/demo.js. Both pages use the trimmed lockup from the owner’s Muse demo and locally served Geist fonts. Only Reddit and LinkedIn are supported. LinkedIn is assisted. X, Indie Hackers and Product Hunt are marked Coming soon.
