import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

const optionalUrl = z.string().url().optional();

export const env = createEnv({
  server: {
    DATABASE_URL: z.string().url(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    AUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? z.string().min(32)
        : z.string().optional(),
    AWS_REGION: z.string().trim().min(1).optional(),
    SES_OUTBOUND_REGION: z.string().trim().min(1).optional(),
    SES_CONFIGURATION_SET: z.string().trim().min(1).optional(),
    AUTH_EMAIL_FROM: z.string().optional(),
    NOTIFY_EMAIL_FROM: z.string().optional(),
    ADMIN_EMAILS: z.string().optional(),
    CRON_SECRET: z.string().min(16).optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    DODO_PAYMENTS_ENVIRONMENT: z
      .enum(["test_mode", "live_mode"])
      .default("test_mode"),
    DODO_PAYMENTS_API_KEY: z.string().optional(),
    DODO_PAYMENTS_WEBHOOK_KEY: z.string().optional(),
    R2_ACCOUNT_ID: z.string().trim().min(1).optional(),
    R2_BUCKET_NAME: z.string().trim().min(1).optional(),
    R2_ACCESS_KEY_ID: z.string().trim().min(1).optional(),
    R2_SECRET_ACCESS_KEY: z.string().trim().min(1).optional(),
    // The worker's address; a bare domain gets https:// (a missing scheme
    // must not fail the whole build).
    WORKER_URL: z
      .string()
      .trim()
      .transform((value) =>
        /^https?:\/\//i.test(value) ? value : `https://${value}`,
      )
      .pipe(z.string().url())
      .optional(),
    WORKER_WAKE_SECRET: z.string().trim().min(16).optional(),
  },
  client: {
    NEXT_PUBLIC_APP_URL: optionalUrl,
    NEXT_PUBLIC_CONTACT_EMAIL: z.string().optional(),
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: z.string().optional(),
    NEXT_PUBLIC_POSTHOG_HOST: optionalUrl,
  },
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    NODE_ENV: process.env.NODE_ENV,
    AUTH_SECRET: process.env.AUTH_SECRET,
    AWS_REGION: process.env.AWS_REGION,
    SES_OUTBOUND_REGION: process.env.SES_OUTBOUND_REGION,
    SES_CONFIGURATION_SET: process.env.SES_CONFIGURATION_SET,
    AUTH_EMAIL_FROM: process.env.AUTH_EMAIL_FROM,
    NOTIFY_EMAIL_FROM: process.env.NOTIFY_EMAIL_FROM,
    ADMIN_EMAILS: process.env.ADMIN_EMAILS,
    CRON_SECRET: process.env.CRON_SECRET,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    DODO_PAYMENTS_ENVIRONMENT: process.env.DODO_PAYMENTS_ENVIRONMENT,
    DODO_PAYMENTS_API_KEY: process.env.DODO_PAYMENTS_API_KEY,
    DODO_PAYMENTS_WEBHOOK_KEY: process.env.DODO_PAYMENTS_WEBHOOK_KEY,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    WORKER_URL: process.env.WORKER_URL,
    WORKER_WAKE_SECRET: process.env.WORKER_WAKE_SECRET,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN:
      process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
