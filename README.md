# GetLaunched

Get your SaaS listed on 100+ directories and launch platforms from one product URL.

This project started from the Slizo codebase. The product features were removed and the UI shell was kept:

- **Theme:** `src/styles/globals.css` (classes prefixed `lms-`), Tailwind, and the fonts in `public/fonts/brand`.
- **Marketing pages:** landing (`src/components/site/Landing.tsx`), pricing, privacy, and terms.
- **Auth:** Better Auth with Google sign-in and Amazon SES magic links at `/api/auth`, plus `/sign-in` and `/sign-up`.
- **Dashboard:** a protected placeholder at `/dashboard`.
- **Analytics:** PostHog, Vercel Analytics, and first-touch attribution in the middleware.

Copy and images marked `TODO` or `placeholder` still need replacing. That includes `src/config/landing.ts`, `src/config/pricing.ts`, the FAQ and founder story in `Landing.tsx`, the legal pages, and the logo, favicon and OG images in `src/app` and `public`.

## Setup

```bash
cp .env.example .env.local # fill in DATABASE_URL, AUTH_SECRET, Google OAuth
pnpm install
pnpm db:setup             # applies the schema, including authentication tables
pnpm dev
```

Google OAuth redirect URI: `<NEXT_PUBLIC_APP_URL>/api/auth/callback/google`.

For the port 3042 preview, set `NEXT_PUBLIC_APP_URL=http://localhost:3042`, register `http://localhost:3042/api/auth/callback/google` in Google Cloud, and run `pnpm dev --port 3042`. Authentication requires the `user`, `account`, `session`, and `verification` tables. Having a database URL alone does not install them. `pnpm db:setup` applies the initial migration to a fresh database. Existing databases created through the SQL scripts need a Prisma migration baseline before using this initial migration.

### Amazon SES email sign-in

Magic links use the same SES v2 SDK and region selection as `email-workspace/lib/email-provider.ts`. Set `AUTH_EMAIL_FROM` to an SES-verified sender, for example `GetLaunched <login@your-verified-domain.com>`. Set `SES_OUTBOUND_REGION` to the sender's SES region. The fallback is `AWS_REGION`, then `ap-south-1`.

The AWS SDK resolves credentials through its standard provider chain. Use an IAM role on supported hosting, a local AWS profile, or `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. Temporary credentials also require `AWS_SESSION_TOKEN`. The identity needs `ses:SendEmail` permission for the chosen SES sender. Keep credentials in `.env.local` or the hosting environment.

`SES_CONFIGURATION_SET` is optional. Set it to the existing configuration set from `email-workspace` when delivery, bounce, and complaint events should go through that workspace's SES event destination. The set must exist in the selected region. No SES inbound setup is needed for sign-in links.

Ensure the database's Better Auth tables exist and `NEXT_PUBLIC_APP_URL` matches the URL where the app runs. After restarting, open `/sign-in`, enter an email address, and click Send magic link. Sign-in links expire after 10 minutes. SES sandbox accounts can send only to verified recipients or the SES mailbox simulator. Live email delivery requires valid AWS credentials and a verified sender. Unit tests mock SES and do not deliver messages.

To check the database portion of sign-in, run `RUN_AUTH_DATABASE_TESTS=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run src/lib/auth.integration.test.ts src/lib/oauth.integration.test.ts`. These tests mock email delivery and Google's token/profile responses, create temporary accounts and sessions, verify that magic links can only be used once and repeat Google login uses the same account, and remove the accounts afterward. They do not send through SES or complete real Google consent. The regular tests also compare Better Auth's required fields with the Prisma models.

## Product and directory catalog

The launch board (`/`) and directory explorer (`/directories`) read the catalog in PostgreSQL. To add the catalog and submission request tables to an existing database and seed the real directories from `src/config/directories.ts`, run the following with your database settings in `.env.local`.

```bash
pnpm exec prisma generate
node --env-file=.env.local node_modules/prisma/build/index.js db execute --schema prisma/schema.prisma --file prisma/catalog.sql
node --env-file=.env.local --import tsx scripts/seed-catalog.ts
```

The seed command can be rerun. It never adds products, removes sample directories, and overwrites each listed directory with the values in the config. The directory page shows the same catalog if the database is empty or unavailable. Directory ratings are Ahrefs Domain Ratings checked on 16 December 2026, and logos are in `public/directory-logos`. Pricing, link types and ratings change, so recheck them periodically. Paid directory submissions are handled by the worker described in [Directory submissions](#directory-submissions).

## Dodo Payments checkout

All hosted checkouts use the official `dodopayments` SDK. Set `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_ENVIRONMENT=test_mode` (or `live_mode`), and `DODO_PAYMENTS_WEBHOOK_KEY`. Use credentials and product IDs from the same Dodo environment.

Everything for sale is on `/pricing`: launches (free, $4.99, $99 with 250 directories), directory submissions ($49, $99) and sidebar ads ($4.99/week). Prices live in `src/config/pricing.ts`, `src/config/directory-service.ts` and `src/lib/ads.ts`. Server-side checkout checks the configured USD amount, product type, billing frequency and absence of a trial before creating a session. Discounts are disabled in checkout.

Register one Dodo webhook at `/api/billing/webhook` for `payment.succeeded` and all `subscription.*` events. Set the endpoint's signing secret as `DODO_PAYMENTS_WEBHOOK_KEY`. Existing `/api/launch/webhook` and `/api/ads/webhook` paths are aliases to the same handler. Use one endpoint to avoid duplicate deliveries. The SDK verifies Standard Webhooks signatures before processing. Checkout redirects grant no access. Use [Dodo's webhook documentation](https://docs.dodopayments.com/developer-resources/webhooks) and dashboard test-mode payments to validate credentials before live use.

## Directory submissions

A paid service offering 100 submissions for $49 or 300 submissions for $99, selected from `src/config/submission-sites.json` (all 861 in use). The list is in priority order: directories that already accepted a product come first, open forms before ones that need an account; then 87 that looked unlikely (badge, paid-only, no form, offline, CAPTCHA, unproven) and, last, 187 found in public launch lists (online when added, not yet tried); all are still tried, since the agent checks each one itself.

1. On `/directories` the customer pastes their URL. The form fetches the name, tagline, description, logo and screenshot (same AI extraction as launches), they choose **100 directories for $49** or **250 directories for $99**, check the details and pay once through Dodo. One paid order per website.
2. The Dodo webhook marks the order paid and creates tasks up to the purchased package limit. They land on `/dashboard/directories/<order>`, which shows every directory with its status (In progress, In review, Live with the listing link, Couldn't list with a plain reason).
3. Open forms are submitted right away, with the customer's GetLaunched inbox as the contact. Directories that need an account wait (shown as **Needs your email**) until the customer sets a **listing email**: either their company address (e.g. `listings@theirdomain.com`) forwarding to their private inbox address `<token>@INBOUND_EMAIL_DOMAIN`, or that inbox address directly. A test email with a code confirms the forwarding works. Directories that want a company email get the forwarded address; magic links and OTPs reach our inbox.
4. The worker (`pnpm worker`) picks up tasks. For each directory a browser agent (Playwright + OpenAI function calling) opens the site, signs up with the listing email and a generated password (stored encrypted), fills the form, uploads the logo and screenshot, reads the verification mail and submits. Links in the listing carry `utm_source=<directory>&utm_medium=directory&utm_campaign=launch`.
5. Every 6 hours for 30 days the worker checks submitted listings and marks them live when the page links the product. When every task is finished the customer gets an email with the totals.

**What the agent won't do.** It never solves CAPTCHAs or works around bot protection, never enters card details, and stays on the directory's own domain (plus common sign-in providers and form builders such as Typeform or Tally, where it never types the password). **CAPTCHAs are swapped, not solved.** A directory behind a human check is replaced by the next one like any other failure (counted against the directory); with no directory left it shows as Couldn't list. Nothing waits for a person. The tools below still work for directories that were already waiting: in the admin, **Submissions → Needs a person → Solve them from any device** (`/admin/assist`) lists them: open one on your phone or laptop and the worker runs the agent while streaming its browser to the page; at the check it's your turn: tap and type on the live picture, then press Done (Skip leaves it). Frames and taps travel through the database (`lms_assist_session`, `lms_assist_input`), so the worker needs no open port. The worker's browser is on a data-center connection, so some Cloudflare checks may keep coming back; for those, run `pnpm worker:assist` on your own computer (it reads `.env.local`; add `--order <id>` for one order): it opens your Chrome, the agent fills each form, and it stops at every check with a terminal prompt and a notification. Solve it in the window and press Enter (`s` skips a directory, `q` stops). Cloudflare "checking your browser" pages continue by themselves once passed. **When a directory can't list the product** (phone verification, social-only sign-in, paid-only, badge required, no form, declined, or two failed attempts; one for a directory that has never worked and has failed twice), the task is marked `replaced` (customers never see it) and the next directory the order doesn't have yet is added, so the order still gets its full count. Each such failure is counted on the site; a site that has failed more often than it worked sorts behind all the others, so the top of the list is the directories that work. Only when no directory is left does a task show as Couldn't list. **Directory list** in the admin still lets you turn a site off. Refunds for orders are under **Order refunds**.

**Mail privacy.** The agent only reads mail sent from the directory it is working on, and only links to that directory's domain or a sign-in provider. Mail is kept 14 days (`/api/cron/daily` deletes older mail). Mail with an SES virus verdict, or addressed to an unknown inbox, is dropped.

### Setup

1. **Dodo:** create one-time USD products for $49 / 100 directories (`DODO_DIRECTORY_100_PRODUCT_ID`) and $99 / 300 directories (`DODO_DIRECTORY_300_PRODUCT_ID`). The legacy `DODO_DIRECTORY_SUBMISSION_ID` is accepted only for the $49 package. Payments come through the existing `/api/billing/webhook`.
2. **SES receiving** (in a region that supports it, e.g. `us-east-1`, `us-west-2` or `eu-west-1`):
   - Verify a subdomain such as `inbox.getlaunched.online` in SES and add its MX record: `10 inbound-smtp.<region>.amazonaws.com`.
   - Create an SNS topic and a receipt rule set (make it active) with a rule for that domain whose action is **Publish to Amazon SNS topic** with encoding **Base64**. Turn on spam and virus scanning.
   - Subscribe `https://<your app>/api/email/inbound` to the topic over HTTPS. The endpoint verifies SNS signatures and confirms the subscription itself.
   - Set `INBOUND_EMAIL_DOMAIN` and `SES_INBOUND_TOPIC_ARN` on the web app, and `INBOUND_EMAIL_DOMAIN` on the worker too: without it nothing is submitted until the customer connects an email.
   - SNS notifications carry mail up to 150 KB, which is plenty for verification emails.
3. **Secrets:** optionally set `DIRECTORY_SECRET_KEY` (otherwise `AUTH_SECRET` encrypts directory logins). The web app and worker must use the same value.
4. **Proof screenshots (Cloudflare R2):** create a private bucket and an R2 API token with Object Read & Write on it, and set `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` on both the web app and the worker. The worker saves the screenshot after each run to `proofs/<order>/<task>/<hash>.jpg` and the row keeps `r2:<key>`; the bucket stays private and customers and admins see screenshots through signed-in routes. A newer run's screenshot replaces (and deletes) the older one, and deleting an account deletes its order's screenshots. Without R2, or if an upload fails, the screenshot stays in the database as before. `pnpm storage:move-proofs` moves screenshots still held in the database (`--dry-run` to count, `--vacuum` to give the space back afterwards); run it once the site and worker have the R2 settings.
5. **Worker:** run it on any always-on server with the web app's environment plus `OPENAI_API_KEY` (and optionally `OPENAI_AGENT_MODEL`, `WORKER_CONCURRENCY`):

   ```bash
   docker build -f worker.Dockerfile -t getlaunched-worker .
   docker run -d --restart unless-stopped --env-file .env.production getlaunched-worker
   ```

   **Idle and wake-up:** with nothing to do for 2 minutes, the worker stops querying the database and closes its connections, so Neon can scale to zero. It sleeps until the next retry or listing check is due (at most 6 hours), and checks all listings together in rounds at 00:00, 06:00, 12:00 and 18:00 UTC. The site wakes it at once when there's work (an order paid or upgraded, an email connected, an admin retrying a directory or opening a CAPTCHA): give the worker a public domain, set `WORKER_WAKE_SECRET` (16+ characters) on both, and `WORKER_URL` (the worker's URL) on the site. The worker listens on `PORT` (`POST /wake` with `Authorization: Bearer <secret>`, `GET /health`).

   Without Docker, `pnpm install && pnpm exec playwright-core install --with-deps chromium && pnpm worker`. On start it syncs the site list into `lms_submission_site` (admin overrides are kept). Stop it with SIGTERM; it finishes the tasks in hand, and any task cut off is requeued after 20 minutes.

Apply the migration with `pnpm db:setup`. Run the browser agent tests with `RUN_BROWSER_TESTS=1 pnpm test`.

## Checks

```bash
pnpm typecheck && pnpm test && pnpm lint && pnpm build
```

## Admin

`/admin` is for the team running GetLaunched. Set `ADMIN_EMAILS` to a comma-separated list of emails; anyone signed in with one of them (and a verified email, which Google and magic-link sign-in both give) sees an **Admin** button on their dashboard. Signed-out visitors are sent to sign in, and everyone else gets a 404. Every admin action checks this again on the server and is written to the `lms_admin_action` audit log shown on the overview.

- **Overview:** what needs attention (refunds, new directory requests, failed emails) and site activity, plus a button that removes the sample products the homepage shows before real launches exist.
- **Launches:** search and filter all launches. **Hide** takes a live launch off the site (its page 404s and it leaves the homepage and rankings) but keeps its votes, comments and launch week, and **Restore** puts it back unless the same website has gone live since. The maker sees a "taken down" notice on their preview and gets an email with the reason you typed.
- **Refunds:** launches flagged _Needs refund_ (paid, but the website went live elsewhere first) have a **Refund** button that refunds the full payment through Dodo's API and records the refund id. Launches that are live must be hidden first. The payment id is saved on launches paid from now on; older ones without it show **Mark refunded**, for after you refund in the Dodo dashboard.
- **Reports:** launches and comments that visitors flagged with **Report** (spam, offensive, broken or other, plus an optional note). Delete the comment, hide the launch, mark the report resolved or dismiss it. Hiding a launch or deleting a comment closes its open reports. Each person can report a thing once, never their own content, and at most 20 times a day.
- **Comments:** search and delete any comment (its replies go with it).
- **Submissions:** the directory submission queue. See [Directory submissions](#directory-submissions).
- **Directory requests:** older free-form requests from the directory pages (the pages now use paid submissions), with a status (New, In progress, Done, Rejected) and a note for each. Marking one Done or Rejected emails the requester (with the note) once, unless you untick the box.
- **Emails:** failed notification emails with their error, and a **Retry** button.

Apply the migration with `pnpm db:setup`.

### Product launches

New Launch opens `/dashboard/product/new` after sign-in. Use `/dashboard/product/new?preview=1` to inspect the editor without signing in. Anonymous previews cannot submit or invoke AI.

Apply `prisma/launch.sql` after `prisma/catalog.sql` on an existing PostgreSQL installation and run `pnpm exec prisma generate`. The launch script adds a unique index on published website URLs. Images are compressed to WebP and saved in PostgreSQL. The application publishes free launches immediately. Paid launches remain pending until a matching verified Dodo payment arrives.

A website can be listed only once. Submissions take a per-website database lock, so two people submitting the same URL at the same moment can't both get through. While someone's paid checkout is open (up to one hour), nobody else can submit that URL. The same person can retry. If a checkout fails to start, the row is marked `issue = 'checkout_failed'` and the URL is released. If a paid launch's payment arrives after someone else has listed the same URL, the webhook marks it `issue = 'duplicate_after_payment'`, logs `Refund needed` with the payment ID, and shows a refund notice on the owner's dashboard. Refund these from the Dodo dashboard. To find them, run `SELECT id, website, "checkoutId" FROM lms_product_launch WHERE issue IS NOT NULL;`.

Directory submission requests are limited to 5 per IP address per hour and 10 per email address per day. The IP comes from `x-forwarded-for` (set by Vercel) and is stored only as a hash salted with `AUTH_SECRET`.

Set `OPENAI_API_KEY` to enable optional URL extraction and description rewrites. The server retrieves the public HTML page, extracts readable content, and sends a limited text excerpt to OpenAI.

`OPENAI_EXTRACTION_MODEL` defaults to `gpt-6-luna`, using the Responses API with strict JSON output, reasoning disabled, a 1,200 output token limit and response storage disabled. Website content is capped at 16,000 characters. Website retrieval checks public IP addresses and pins DNS results on each redirect. Live extraction requires a valid key and quota. Automated AI tests mock the provider response.

Launch weeks run Monday through Sunday in UTC. The catalog stores `launchedAt` when a listing is first published, and the homepage selects the current week by default. Free submissions publish immediately. Paid submissions use the week in which verified payment confirmation publishes them. Repeated publication does not move an existing listing into another week. Apply pending Prisma migrations with `pnpm db:setup` before running the updated app.

With the app running, `RUN_AUTH_DATABASE_TESTS=1 RUN_AUTH_HTTP_TESTS=1 RUN_PRODUCT_HTTP_TESTS=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run src/lib/oauth.integration.test.ts` tests a temporary free submission through the HTTP API, its current-week homepage row, exclusion from the previous week, and the complete product page. Google responses are mocked and temporary records are removed afterward.

Configure the one-time USD Dodo products below in the same environment as the server key. Checkout uses the provider plan prices, so verify that each configured ID matches its displayed amount before enabling checkout.

| Environment variable   |  USD | Includes                 |
| ---------------------- | ---: | ------------------------ |
| DODO_LAUNCH_PREMIUM_ID | 4.99 | Premium                  |
| DODO_LAUNCH_BUNDLE_ID  |   99 | Premium, 250 directories |

Successful `payment.succeeded` events publish matching paid launches. The handler retrieves the current payment and checks the saved checkout and owner before publication. The $99 launch also creates a directory order with the same checkout ID; the same payment event queues its 250 submissions, and refunding the launch stops the ones not yet submitted. `total` on a launch is in US cents.

For the optional publication test set `LAUNCH_TEST_DATABASE` to a local test database on 127.0.0.1 with both tables installed, then run `pnpm check`. This test uses simulated authentication, inserts a temporary product and removes it afterward.

### Product pages, upvotes and comments

Every published launch has a public page at `/products/<id>` that anyone can open and share. It has its own title, description, share image (`/products/<id>/opengraph-image`) and sitemap entry. Signed-out visitors can read everything. Clicking **Upvote** or **Sign in to join the discussion** opens `/sign-in` with `returnTo` set to the product page (and `#comments`), so people come back to the same product after signing in. They then click upvote once more. The page doesn't vote automatically after sign-in, because a shared link could otherwise make visitors upvote without meaning to.

Upvotes are stored one per person per product in `lms_product_vote`, and the catalog listing's `score` is the vote count that ranks the homepage. Repeated or simultaneous clicks count once. Comments are stored in `lms_product_comment` and limited to 1,000 characters, 5 per person per 10 minutes and 50 per day. The comment's author or the product's maker can delete it. Comment authors show by name only, never by email. Until a paid launch is confirmed, only its maker can open its page, which shows a "Only you can see this page" notice. Apply the migration with `pnpm db:setup`.

#### Replies and notifications

Comments can be replied to, one level deep. A reply to a reply joins the same thread, and the person replied to is the one notified. Deleting a comment deletes its replies. The **Discussion** count includes replies.

The header bell shows notifications stored in `lms_notification`. The maker is notified about upvotes, comments and replies on their launch. A comment's author is notified about replies to it. Nobody is notified about their own actions, and nobody gets two notifications for the same event. Each person's upvote notifies the maker once. Removing the upvote withdraws an unread notification, and upvoting again doesn't add another. The bell polls every 60 seconds while the tab is visible. Opening it marks everything read, and each item links to the product or the exact comment (`#comment-<id>`). Apply the migration with `pnpm db:setup`.

#### Notification emails

Makers also get emails through Amazon SES (same region and credentials as sign-in):

- **New comments:** someone else comments on their launch or replies to their comment there. At most 10 comment emails per maker per hour; the rest are skipped and still show in the bell.
- **Upvote milestones:** the 1st, 10th, 50th, 100th, 500th and 1,000th upvote. The maker's own upvote never triggers one. A vote that lands a few past a milestone (within 10%) still counts, so concurrent votes can't skip it.
- **Weekly ranking:** reaching the top 3, and reaching #1, among this week's launches, ranked the way the homepage ranks them (paid first, then upvotes). Only counts once the week has at least 5 launches, and is sent while that week is still running.

Makers also get service emails, which can't be turned off, when an admin takes their launch down, restores it or refunds it, and people who asked to be listed on directories get one when their request is marked Done or Rejected. Every email goes out at most once (`dedupeKey`). Removing and re-adding an upvote doesn't resend a milestone. Emails are written to the `lms_email_notification` outbox inside the vote or comment transaction and sent right after the response (Next.js `after()`). Each row ends as `sent`, `skipped` (with the reason in `error`, e.g. `opted_out` or `sender_not_configured`) or `failed`. Failed sends are retried, up to 3 attempts within a day, the next time an email is delivered. A send that never finished (the server stopped mid-send) is picked up again after 10 minutes.

The sender is `NOTIFY_EMAIL_FROM`, falling back to `AUTH_EMAIL_FROM`. Without a usable sender, rows are marked `skipped`. Emails are HTML with a plain-text version, and link logos through `/api/products/<id>/logo` (a PNG, because email clients don't show the stored WebP) and `/email/logo.png`, so `NEXT_PUBLIC_APP_URL` must be the public URL. Makers can turn off comment emails, milestone/ranking emails and the weekly winners email separately from **Email notifications** on `/dashboard`. Each email has an unsubscribe link (`/unsubscribe`, which asks before unsubscribing so link scanners can't) and `List-Unsubscribe` one-click headers (`POST /api/email/unsubscribe`), signed with `AUTH_SECRET`.

#### Directory emails

The daily cron also emails makers a short list of the best directories with a link to the full list: a day after their launch goes live, a day after their free directories finish, and once to everyone who launched before (up to 100 a day). At most two per person, 14 days apart, and none after paying for directories. The email never mentions prices or the submission service. Preview it under **Emails** in the admin.

#### Weekly winners email

Every Monday the daily cron (`/api/cron/daily`, scheduled in `vercel.json` for 09:00 UTC) emails last week's top 3 launches to every user who hasn't turned it off. The cron needs `CRON_SECRET` (16+ characters), which Vercel sends as `Authorization: Bearer <secret>`. Without it the route answers 503. The digest is only queued in the first 3 days of a week, so a late or repeated run never sends last week's winners twice or too late (`digest:<week>:<user>` dedupe keys). Each run also sends any queued or retryable emails, in batches, for up to 45 seconds.

### Maker tools

- **Edit after launch:** the maker can change the name, tagline, description, logo, screenshots and details from **Edit** on the product page or dashboard (`/dashboard/product/<id>/edit`). The website can't change, and refunded launches can't be edited. Changes update the homepage listing right away.
- **Badge:** the product page shows its maker an embed code for a "Featured on GetLaunched" badge (`/api/products/<id>/badge`, SVG, light or `?theme=dark`). It shows the live upvote count, and "#1/#2/#3 Product of the Week" once the launch finishes a week in the top 3. The badge links back with `?ref=badge`.
- **Stats:** page views and website clicks per day, in `lms_product_stat`, shown only to the maker on the product page (last 14 days) and as totals on the dashboard. Each browser counts once a day for views and once a session for clicks, the maker's own visits don't count, and bots, link previews and requests from other sites are ignored. The **Visit website** link still goes straight to the website (no redirect), so `nofollow` rules for free launches are unchanged.
- **Maker profiles:** `/makers/<id>` lists a maker's live launches with their name, photo and total upvotes, and is linked from "Launched by" on product pages. Only makers with at least one live launch have a profile, and emails are never shown.

Apply the migration with `pnpm db:setup`.

### Sidebar advertising

Both ad slots are 220 × 200 CSS pixels and link to `/dashboard/ads/new?slot=left` or `slot=right`. The authenticated form reuses OpenAI extraction, accepts an optional logo, previews the ad and requires explicit consent to automatic weekly renewal. Placements rotate every 20 seconds when more than one paid ad uses a sidebar.

Set `DODO_AD_WEEKLY_PRODUCT_ID` to a recurring USD product priced at **499 cents every 1 Week**, with no trial. Configure a long subscription duration (Dodo recommends 20 Years for ongoing subscriptions), independently of the weekly billing frequency. The app checks the amount and interval before checkout. Applicable taxes appear at checkout. No real subscription has been charged by the automated tests.

The shared webhook retrieves current payment and subscription records. An ad receives paid coverage only for the service period on a successful payment. Old payments cannot grant a new week, and usage-only or failed payments cannot extend coverage. Subscription events refresh cancellation and pause status from Dodo. Expired coverage is excluded from public inventory, which refreshes every minute.

Users can open **Your ads** from the account dropdown at `/dashboard/ads` and use **Manage / cancel subscription** to access the Dodo customer portal. No email is sent when creating the portal session. Apply database migrations with `pnpm db:setup`.

AI URL autofill imports website media in both product and ad forms. The server resolves favicon/apple-touch-icon links (including a `/favicon.ico` fallback) and Open Graph/Twitter preview images against the final page URL. Downloads reuse public-address DNS checks on every redirect, byte limits and timeouts. PNG, JPEG, SVG, WebP and ICO inputs are converted to bounded WebP uploads. Product icons fill the logo field, preview images fill the gallery, and ads save both the logo and optional preview artwork. Existing uploaded images are preserved. Missing or invalid media never blocks text autofill. Apply the ad preview migration with `pnpm db:setup`.
