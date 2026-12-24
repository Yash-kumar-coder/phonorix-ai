# Phonorix AI

Use Node 22 or 24. Run `npm ci` and `npm run dev`. Open http://localhost:3000. Public demos run without configuration. Account access requires the Supabase setup below.

| Route | Purpose |
| --- | --- |
| `/`, `/demo` | Product overview and interactive demo with an owner-supplied video |
| `/privacy`, `/terms` | Privacy and terms |
| `/login`, `/forgot-password` | Email login, signup and password recovery via `/update-password` (`/signup` redirects to `/login`) |
| `/dashboard` | Session-protected Approval Replies, Activity, Product and Settings |
| `/api/scan` | Authenticated manual scan (POST) or Vercel Cron (GET) |
| `/api/extension` | Dashboard pairing and warmup controls, bearer-authenticated polling, claims and results |
| `/api/reddit` | Owner-only confirmed submission of an approved draft (POST) |
| `/auth` | Legacy redirect to login |
| `/sitemap.xml`, `/robots.txt` | Public discovery and crawl guidance |
| Unknown URL | Branded HTTP 404 |

## Demo boundaries

The public demo and landing illustration use local examples. The signed-in dashboard reads Supabase. It never substitutes examples for missing data. Activity shows actual review counts and confirmed Reddit submissions and extension-reported LinkedIn comments. LinkedIn defaults to manual sharing until you pair Chrome and explicitly queue a reply. Unavailable engagement data appears as —. No DMs or billing.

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
4. **Edit** keeps the draft pending. **Approve** and **Reject** save decisions and activity atomically. A stale version cannot be approved. Approve & copy never queues a job. LinkedIn Approve & post authorizes automatic submission. Only the configured owner can then select **Post to Reddit** and confirm. If delivery is ambiguous, check the original thread before manually sharing. Automatic resends are blocked. A confirmed Reddit comment counts as both approved and posted. Manual shares cannot be measured.

## Checks and deployment

Run `node --experimental-strip-types --test tests/*.test.mjs` for mocked provider checks on Node 22.13+ or 24. Run `npm run lint`, `npm run typecheck`, `npm run build`, then `npm start`. With that server running, `node check.mjs` runs a Chromium smoke test at widths from 320px to 1440px against the unconfigured demo. Set CHROMIUM to your executable path if different from /usr/bin/chromium.

Import the project root on Vercel using the Next.js preset and default build settings.

## Muse templates

The landing and demo pages render trusted, checked-in HTML from components/muse. Keep both template paths in next.config.js for server rendering. Never interpolate visitor input into these files. Their styles live in app/landing.css and app/demo/demo.css. Their local interactions live in public/landing.js and public/demo.js. Both pages use the trimmed lockup from the owner’s Muse demo and locally served Geist fonts. Only Reddit and LinkedIn are supported. LinkedIn supports manual sharing and optional Chrome posting. X, Indie Hackers and Product Hunt are marked Coming soon.

## Chrome extension MVP

LinkedIn may prohibit automated commenting and restrict an account. Check its current terms and permissions before use. Use manual sharing where automation is prohibited. Never use this for artificial engagement. This MVP is only for the signed-in member’s personal account.

1. Apply [the LinkedIn extension migration](supabase/migrations/20261224072833_linkedin_extension.sql) once after Step 2. Use the existing Supabase URL, publishable key and server-only SUPABASE_SECRET_KEY. The extension targets https://phonorix-ai.vercel.app. No provider keys go in Chrome.
2. Install [the extension ZIP](https://phonorix-ai.vercel.app/phonorix-extension.zip) by extracting it, opening chrome://extensions, enabling Developer mode and choosing **Load unpacked** on the folder containing manifest.json. For upgrades, replace the files in the same directory and click **Reload**.
3. Refresh [the dashboard](https://phonorix-ai.vercel.app/dashboard). With your own LinkedIn account signed in to the same Chrome profile, open **Settings → Add Extension → Connect extension**. Chrome briefly opens your LinkedIn feed to verify the profile and then closes that tab. Check for **Connected**. If needed, choose **Generate code** and paste it into the extension popup. No profile photo is required. The extension checks personal navigation links, member metadata and the LinkedIn self-profile redirect locally. Update an unpacked install by replacing the files, clicking Reload at chrome://extensions and refreshing the dashboard. For LI_SIGN_IN sign in first, for LI_CHECKPOINT finish LinkedIn’s verification, and for LI_ACCESS allow Chrome site access to www.linkedin.com. LI_PARTIAL means Chrome found a session without a stable ID. Posting stays paused until you check your personal profile and choose Resume in the extension popup to bind that account. Names and headlines alone never authorize posting. Missing identifiers trigger one profile recheck before text entry. If the editor still cannot be verified, posting stops. Account mismatch reports include available public handles, never cookies or photo IDs.

   Only the top-level production dashboard may initiate one-click pairing. Localhost shows installation status only. A short-lived, single-use code travels on a dedicated message port. The worker exchanges it for a revocable credential stored locally. No LinkedIn passwords or session cookies are collected.
4. Set a warmup target in Settings. The default is five verified comments. You can choose comments or distinct UTC days with a verified submission. Phase 1 searches for fresh LinkedIn posts. Queue only helpful responses to genuine questions published within 72 hours. Undated posts cannot be queued in Phase 1. Review every word for promotions, links and product references. Automated checks catch literal product names and common link patterns, but cannot determine meaning.
5. **Approve & post** queues exactly the reviewed text. **Approve & copy** stays manual. Existing approvals are never backfilled. Chrome checks every three minutes while running. The server limits each user to ten claims per rolling 24 hours and a 15-minute minimum gap, including failed attempts. The worker checks the post, account, editor and reply before submitting once. A visible matching comment with an identifier or link is required for a posted receipt. Activity trusts the paired browser’s report. It cannot independently verify LinkedIn or count manual shares.
6. Use Pause/Resume in the popup. On a restriction, CAPTCHA, identity mismatch or uncertain submission, stop and inspect LinkedIn before resuming. Never bypass platform controls. A lost receipt can be retried without repeating the click. A stale in-flight job becomes unconfirmed and pauses the connection on the next poll after ten minutes. Revoking or regenerating the code invalidates the previous token, cancels queued jobs and resets warmup. A click already dispatched cannot be recalled. Revoke before uninstalling or changing accounts.
7. After reaching the target, finish outstanding jobs, refresh status and manually choose **Switch to Phase 2**. Only future Phase 2 drafts may include a relevant, disclosed product reference. Every comment still requires individual approval. No account creation, votes, likes, follows or DMs.

The server stores only digests of pairing credentials. The revocable token stays in local extension storage. Keep the Chrome profile private. The extension only contacts the production Phonorix API and interacts with www.linkedin.com. The modal and editor selectors may need updates as LinkedIn changes its DOM. Confirm a single permitted test post in owner Chrome before any distribution.

Run `node --experimental-strip-types --test tests/*.test.mjs` and `npx eslint extension`. Run tests/extension.sql only in a disposable database after all migrations. It rolls back fixtures.

### Chrome Web Store later

Review LinkedIn permissions and Chrome Web Store policies first. Add store icons, screenshots, support contact and privacy disclosures covering local identity checks, tokens and submitted content. Test the final package, increment the version and zip the contents of extension/ with manifest.json at the root. Register a developer account, upload the ZIP in the developer dashboard, justify each permission, supply review instructions and submit for review. Publish only after approval.

## Extension downloads and engagement

After the extension migration, apply [engagement SQL](supabase/migrations/20261224074505_engagement.sql) once. Then apply [pairing SQL](supabase/migrations/20261224075909_issue_extension_code.sql) once. No new keys are needed. Run tests/engagement.sql and tests/issue-extension-code.sql only against a disposable migrated test database. First-time pairing returns the database expiry. Replacing an active connection requires explicit confirmation.

In Dashboard → Settings → Add Extension, download [the ZIP](https://phonorix-ai.vercel.app/phonorix-extension.zip), extract it and load that directory at chrome://extensions. For an existing unpacked installation, replace the files in the same directory and click Reload. Keep the same Chrome profile. The dashboard shows LinkedIn posts confirmed since midnight UTC. The safety cap still uses attempts over a rolling 24 hours. Dashboard pause and resume apply to posting and metrics.

To refresh the download after changing the extension, increment the manifest version, then run this command from the repository root and commit the updated archive with the sources.

```sh
(cd extension && zip -X ../public/phonorix-extension.zip manifest.json dashboard.js linkedin.js worker.js popup.html popup.js)
```

Engagement counts source posts with a confirmed reply. Manual shares cannot be verified. The All, Reddit and LinkedIn filters recalculate totals from available numbers only. Source likes include LinkedIn reactions. Each reply has separate reactions and replies. Reddit social counts are unavailable. An em dash means unknown, including hidden or abbreviated counts and views on other people's posts.

When no approved post is waiting, the extension requests a read-only job from POST /api/extension using metrics-next. The server limits checks to one attempt per post per 24 hours and one per user per 15 minutes. A metrics-report requires the paired token and a single-use five-minute ticket. Chrome reads visible counters on the matching LinkedIn post, checks the active profile and requires matching authorship and an analytics link for views. It does not treat impressions as views. Missing counters, layout changes and language differences may prevent measurement. Data is reported by the paired browser.

To track product clicks, save a public product URL, then select Edit → Insert tracked product link, review the destination, save and approve. The link is disabled during LinkedIn warmup. The /r/[id] route resolves only an approved draft containing that exact Phonorix link. The destination is fixed when generated. Counts represent redirect requests, not unique visitors. HEAD requests, recognized previews and prefetches are excluded. Other automated traffic may still count.
