# Environment setup

Audited against the application, API routes, worker, database schema and `.env.example` on 17 December 2026. Set local values in `.env.local`; set production values in your hosting provider. Keep the file out of Git. Values marked present below were checked for presence, not independently validated with the provider. No secret values are included in this report.

## Current local configuration

Present: `DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OPENAI_API_KEY`.

`AUTH_EMAIL_FROM` is a placeholder. AWS credential environment variables, local AWS profile files, Dodo credentials/product IDs, inbound-mail settings, `ADMIN_EMAILS` and `CRON_SECRET` are missing. Hosted IAM role credentials were not tested. Model, region and concurrency settings can use their documented defaults below.

## Application and sign-in

| Variable | Required for | Value |
| --- | --- | --- |
| `DATABASE_URL` | All database features | PostgreSQL connection URL; already present. |
| `AUTH_SECRET` | Sessions, sign-in and signed email links | Stable random secret, at least 32 characters; already present. |
| `NEXT_PUBLIC_APP_URL` | Auth redirects, checkout returns, canonical URLs and email links | `http://localhost:3042` locally. Your exact HTTPS origin in production, including `www` if used. |
| `GOOGLE_CLIENT_ID` | Google sign-in | Google OAuth Web application client ID; already present. |
| `GOOGLE_CLIENT_SECRET` | Google sign-in | Matching client secret; already present. |
| `OPENAI_API_KEY` | URL autofill, copy rewrites and directory browser agent | OpenAI project API key; already present. |
| `OPENAI_EXTRACTION_MODEL` | Optional AI model override | Current code default is `gpt-6-luna`. |

Register `http://localhost:3042/api/auth/callback/google` and the matching production callback in Google Cloud. The app sets Better Auth's base URL explicitly from `NEXT_PUBLIC_APP_URL`. [Google provider setup](https://better-auth.com/docs/authentication/google).

## Amazon SES sending

Used by magic links, notifications, directory email-forwarding verification and reports.

```dotenv
AWS_REGION=ap-south-1
SES_OUTBOUND_REGION=ap-south-1
AUTH_EMAIL_FROM="GetLaunched <login@yourdomain.com>"
AWS_ACCESS_KEY_ID=YOUR_AWS_ACCESS_KEY_ID
AWS_SECRET_ACCESS_KEY=YOUR_AWS_SECRET_ACCESS_KEY
```

Use the region where your SES sender identity is verified; the example region is the app's current fallback. Sender identity verification and production sending access must be configured in SES. IAM permissions must allow `ses:SendEmail` for your sender.

The AWS SDK also accepts role or profile credentials, so access-key environment variables are unnecessary when those are configured. Temporary AWS credentials additionally require `AWS_SESSION_TOKEN`. [AWS credential resolution](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html).

Optional:

- `NOTIFY_EMAIL_FROM`: a separate verified notification sender; defaults to `AUTH_EMAIL_FROM`.
- `SES_CONFIGURATION_SET`: an existing SES configuration set in the outbound region. Omit it when unused.
- `AWS_PROFILE`: an existing local AWS profile if using profile-based credentials.

## Dodo Payments

```dotenv
DODO_PAYMENTS_ENVIRONMENT=test_mode
DODO_PAYMENTS_API_KEY=YOUR_DODO_API_KEY
DODO_PAYMENTS_WEBHOOK_KEY=YOUR_DODO_ENDPOINT_SIGNING_SECRET
```

Use `live_mode` for real payments, with live credentials and live product IDs. Each exposed checkout needs its corresponding product below. The server checks the configured USD price and billing interval before creating checkout. Recurring products must have no trial.

| Product ID variable | Amount and period | Used for |
| --- | --- | --- |
| `DODO_DIRECTORY_100_PRODUCT_ID` | $49 one-time | 100 directory submissions |
| `DODO_DIRECTORY_300_PRODUCT_ID` | $99 one-time | 300 directory submissions |
| `DODO_AD_WEEKLY_PRODUCT_ID` | $4.99 every 1 Week | Recurring sidebar ad |
| `DODO_LAUNCH_PREMIUM_ID` | $4.99 one-time | Premium launch |
| `DODO_LAUNCH_BUNDLE_ID` | $99 one-time | Premium launch + 300 directory submissions |

`DODO_DIRECTORY_SUBMISSION_ID` is a legacy alias accepted only for the $49 / 100-directory package. It is unnecessary when `DODO_DIRECTORY_100_PRODUCT_ID` is set. Free launches without paid extras need no product ID.

Register one public HTTPS webhook at `/api/billing/webhook`, subscribing to `payment.succeeded` and all subscription events. Put that endpoint's signing secret in `DODO_PAYMENTS_WEBHOOK_KEY`. For local development, webhook delivery needs a public tunnel or provider forwarding. [Dodo webhook setup](https://docs.dodopayments.com/developer-resources/webhooks).

## Directory inbox and browser worker

```dotenv
INBOUND_EMAIL_DOMAIN=inbox.yourdomain.com
SES_INBOUND_TOPIC_ARN=arn:aws:sns:REGION:ACCOUNT_ID:TOPIC_NAME
# Set this before storing directory passwords, and share it with the worker.
DIRECTORY_SECRET_KEY=YOUR_STABLE_RANDOM_DIRECTORY_SECRET
WORKER_CONCURRENCY=2
# Optional model override; omit to use OPENAI_EXTRACTION_MODEL.
OPENAI_AGENT_MODEL=gpt-6-luna
# Optional: use an installed Chromium binary instead of Playwright's browser.
# CHROMIUM_PATH=/absolute/path/to/chromium
```

Configure SES receiving for the inbox domain, its MX record, and an active receipt rule with a **Publish to SNS** action using **Base64** encoding. Subscribe the public HTTPS `/api/email/inbound` endpoint to that topic. The topic must be in the receiving SES region, which can differ from your outbound sending region. This action must include the full MIME content; an SNS notice attached to a different SES action is insufficient. The current implementation handles inline SNS email content, not S3 objects. [SES SNS action](https://docs.aws.amazon.com/ses/latest/dg/receiving-email-action-sns.html).

Run the worker on an always-on machine with Chromium and its system libraries, using `worker.Dockerfile` or the README setup. The web app and worker must share `DATABASE_URL`, `AUTH_SECRET` and the directory encryption key, plus valid OpenAI and SES settings for the worker's AI and email tasks. The worker does not start with `pnpm dev` or `pnpm start`.

For a local worker, explicitly load the environment:

```bash
node --env-file=.env.local node_modules/tsx/dist/cli.mjs --tsconfig tsconfig.json src/worker/main.ts
```

`DIRECTORY_SECRET_KEY` falls back to `AUTH_SECRET` when omitted. Do not leave it as an active empty assignment, and do not change an encryption key after storing passwords without a key migration. Likewise, omit `OPENAI_AGENT_MODEL` entirely if relying on the fallback; an empty assignment is not an override model name. The example file comments out these optional assignments.

## Administration and scheduled jobs

```dotenv
ADMIN_EMAILS=your-admin-email@yourdomain.com
CRON_SECRET=YOUR_RANDOM_SECRET_AT_LEAST_16_CHARACTERS
```

`ADMIN_EMAILS` is a comma-separated allowlist. Admins must sign in with a verified email. `CRON_SECRET` protects `/api/cron/daily`; a scheduler must call it with `Authorization: Bearer <CRON_SECRET>`. `vercel.json` declares the daily schedule. This job promotes scheduled launches, checks badges, queues reports/digests, delivers queued email and cleans old inbound mail/rate limits. On a different host, configure the scheduler there. Merely setting the secret does not start a local scheduler.

Generate new secrets with `openssl rand -hex 32`. Keep existing session/encryption secrets stable.

## Optional public settings

| Variable | Purpose / default |
| --- | --- |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Contact links and footer email icon. |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` | Enables PostHog analytics. |
| `NEXT_PUBLIC_POSTHOG_HOST` | PostHog ingestion host; default `https://us.i.posthog.com`. Use your project's region. |

`NODE_ENV` is set by Next.js and the worker Docker image. `MEDIA_DEBUG=1` enables image-import diagnostics during debugging. `SKIP_ENV_VALIDATION` is a development escape hatch, not a requirement. Test flags such as `RUN_AUTH_DATABASE_TESTS`, `RUN_BROWSER_TESTS` and `LAUNCH_TEST_DATABASE` are only for running their test suites. `PLAYWRIGHT_BROWSERS_PATH` is already set in the worker Docker image. None of these need adding for a normal web deployment. Vercel Analytics and Speed Insights use their deployment integration, with no custom app keys read by this code.

## Beyond environment variables

- Apply migrations (`pnpm db:setup`) and restart the app after server environment changes. Rebuild for `NEXT_PUBLIC_*` changes in production. The local database migrations were applied during this audit.
- Set OAuth callback URLs, SES verification/DNS/receipt rules and Dodo webhook delivery in their respective services.
- Start the directory worker separately and configure the cron schedule.
