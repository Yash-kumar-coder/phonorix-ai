# Phonorix AI

Use Node 22 or 24. Run `npm ci` and `npm run dev`. Open http://localhost:3000. Public demos run without configuration. Account access requires the Supabase setup below.

| Route | Purpose |
| --- | --- |
| `/`, `/demo` | Product overview and interactive demo with an owner-supplied video |
| `/privacy`, `/terms` | Privacy and terms |
| `/login`, `/forgot-password` | Email login, signup and password recovery via `/update-password` (`/signup` redirects to `/login`) |
| `/dashboard` | Session-protected Approval Replies, Activity, Product and Settings |
| `/api/scan` | Authenticated manual scan (POST) or Vercel Cron (GET) |
| `/api/reddit` | Owner-only confirmed submission of an approved draft (POST) |
| `/auth` | Legacy redirect to login |
| `/sitemap.xml`, `/robots.txt` | Public discovery and crawl guidance |
| Unknown URL | Branded HTTP 404 |

## Demo boundaries

The public demo and landing illustration use local examples. The signed-in dashboard reads Supabase. It never substitutes examples for missing data. Activity shows actual review counts and confirmed Reddit submissions. LinkedIn is always manual. Unavailable engagement data appears as —. No DMs or billing.

## Supabase setup

1. In the Mumbai project, review legacy dependencies and auth triggers first. The SQL editor query below lists custom signup triggers. If a DocSetly trigger still writes the old profile schema, remove or adapt that specific trigger after review before migrating.
   ```sql
   select tgname, pg_get_triggerdef(oid), pg_get_functiondef(tgfoid)
   from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;
   ```
2. Run [the entire migration](supabase/migrations/20261219000100_phonorix.sql) once in SQL Editor. It replaces empty public.devices, licences and profiles, aborting on data or unresolved dependencies. Auth users are preserved and backfilled. One product row per account, including platform choices. Owner-only RLS and composite foreign keys isolate records. Opportunities, drafts and activity are read-only for authenticated clients.
3. In local .env.local and in Vercel project settings set the following two public variables. Copy the publishable key from Supabase Project Settings → API Keys. Never put a secret or service role key in a public variable. Redeploy after setting the values.
   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://wqgypynjdwkwjahvoovs.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your publishable key>
   ```
4. Enable Email in Auth → Providers and enable email confirmation. Set Site URL to https://phonorix-ai.vercel.app and allow these exact redirect URLs, including the recovery query. Use the default email templates with ConfirmationURL. Open confirmation and reset links in the browser that requested them so PKCE can read the verifier.
   - https://phonorix-ai.vercel.app/auth/callback
   - https://phonorix-ai.vercel.app/auth/callback?recovery=1
   - http://localhost:3000/auth/callback
   - http://localhost:3000/auth/callback?recovery=1
5. Verify signup, email confirmation, Product save and reload, Settings → Log out, login and Forgot password → /update-password. Enable Google in Supabase Auth and register the Supabase provider callback in Google Cloud. Continue with Google returns through the same site `/auth/callback` route. No Google credentials belong in the frontend.

## Intent Engine setup

For a project already running Step 1, skip the original migration. Apply [Step 2 SQL](supabase/migrations/20261223110537_phonorix_intent_engine.sql) **once** in Supabase SQL Editor if it has not been applied. It adds scan timestamps, rate limiting and delivery state, plus RPCs for scan claims, scoring, review, counts and posting. It does not clear data.

Keep both existing `NEXT_PUBLIC_SUPABASE_*` variables. Add the following **server-only** values to Vercel Production and redeploy. Use an ignored `.env.local` for local development. Never send keys through chat, store them in Git or give these variables a `NEXT_PUBLIC_` prefix.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_SECRET_KEY` | Required for scans. Supabase project settings → API Keys → Secret key (`sb_secret_…`). Bypasses RLS, so only the server may use it. |
| `CRON_SECRET` | Required for scheduled scans. Generate with `openssl rand -hex 32`. Vercel Cron supplies the bearer header. |
| `GEMINI_API_KEY` | Preferred AI provider. Gemini 3.5 Flash-Lite generates queries, scores posts and drafts replies. On transient drafting errors it retries twice with backoff before trying Gemini 3.8 Flash if listed. Each reply retries independently. Gemini 3.8 Flash also backs up scoring. The scanner checks the key’s model catalog at runtime, scores in batches of six and retries transient errors with backoff. Unscored posts stay queued. Check availability and quotas for your account. |
| `OPENAI_API_KEY` | Alternative if no Gemini key. Uses GPT-6 Luna and GPT-6.2 Sol. A Gemini failure does not silently incur OpenAI charges. |
| `EXA_API_KEY` | Searches public LinkedIn posts and Reddit threads. Without it, LinkedIn is skipped with a notice. |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | Optional for discovery. Set both for Reddit OAuth. Missing credentials or a Reddit HTTP 403 select Exa when available. With neither OAuth nor Exa, limited public Reddit search may be blocked. |
| `REDDIT_USER_AGENT` | Optional descriptive identifier with your Reddit contact. Defaults to the Phonorix web app identifier. |
| `REDDIT_USER_TOKEN`, `REDDIT_OWNER_USER_ID` | Optional direct posting. Provide a Reddit OAuth access token with `submit` scope and the **Supabase Auth user UUID** allowed to use it, plus the app credential pair. Rotate expired tokens manually. Everyone else uses copy and manual sharing. |

### Operation

1. Save your product and enabled platforms, then select **Find customers now**. This calls `POST /api/scan` with JSON and a verified session. The database limits scans to one per user per ten minutes. Disable both platforms and save to pause future scans.
2. Vercel schedules `GET /api/scan` daily at 03:00 UTC via `vercel.json`. Only an exact `Authorization: Bearer <CRON_SECRET>` is accepted. Eligible products are claimed oldest first, skipping the past 22 hours. The worker stops claiming after 90 seconds within a 300-second invocation. If more remain, another authorized invocation can continue. Provider calls may incur costs. Set quotas before enabling.
3. Queries use product details with a keyword fallback. Exa runs three searches per enabled platform (up to six requests per scan plus one Reddit fallback), asking about the goal, tool recommendations and a specific struggle. Each search requests up to 30 results. Intent phrasing and LinkedIn date windows (7, 30 or 90 days) rotate by ten-minute interval and day. Broader searches retain undated results. When filtered Reddit searches yield no usable threads, one broader search uses Reddit discussion phrasing without a domain or text requirement. If that also finds no threads, one rate-limited public Reddit JSON search runs without OAuth. Reddit may deny access. Only public Reddit thread URLs with a title or excerpt qualify. For founder products one search targets r/SaaS, r/startups, r/Entrepreneur and r/indiehackers. Exa restricts results to Reddit thread and LinkedIn post paths. Direct Reddit requests use a shared database throttle and respect 429 backoff. Requests for help rank first, newest first within each group. URLs are normalized and deduplicated per user. Existing URLs are excluded before choosing up to 30 new posts. Interrupted work uses spare capacity or a separate batch of up to six when the fresh pool is full. Without either AI key, posts remain unscored. The scan notice shows counts per platform, new and previously seen posts, those below 50, qualifying posts, and drafts waiting for retry. Scores below 50 stay out of Approval Replies. Previously scored URLs are not billed for rescoring or drafted again. Successful qualifying drafts are saved as pending. Safety notes are general guidance. Check actual community rules at the source.
4. **Edit** keeps the draft pending. **Approve** and **Reject** save decisions and activity atomically. A stale version cannot be approved. Approval never publishes. Only the configured owner can then select **Post to Reddit** and confirm. If delivery is ambiguous, check the original thread before manually sharing. Automatic resends are blocked. A confirmed Reddit comment counts as both approved and posted. Manual shares cannot be measured.

## Checks and deployment

Run `node --experimental-strip-types --test tests/*.test.mjs` for mocked provider checks on Node 22.13+ or 24. Run `npm run lint`, `npm run typecheck`, `npm run build`, then `npm start`. With that server running, `node check.mjs` runs a Chromium smoke test at widths from 320px to 1440px against the unconfigured demo. Set CHROMIUM to your executable path if different from /usr/bin/chromium.

Import the project root on Vercel using the Next.js preset and default build settings.

## Muse templates

The landing and demo pages render trusted, checked-in HTML from components/muse. Keep both template paths in next.config.js for server rendering. Never interpolate visitor input into these files. Their styles live in app/landing.css and app/demo/demo.css. Their local interactions live in public/landing.js and public/demo.js. Both pages use the trimmed lockup from the owner’s Muse demo and locally served Geist fonts. Only Reddit and LinkedIn are supported. LinkedIn is assisted. X, Indie Hackers and Product Hunt are marked Coming soon.
