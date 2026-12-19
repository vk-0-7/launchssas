import { magicLink } from "better-auth/plugins";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { env } from "~/env";
import { db } from "~/server/db";
import { trackServerEvent } from "~/server/analytics";
import { sendSignInEmail } from "~/server/email";
import { authBaseURL, signInMethod, trustedOrigins } from "./auth-config";

const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          prompt: "select_account" as const,
        },
      }
    : undefined;

const baseURL = authBaseURL(process.env.NODE_ENV, env.NEXT_PUBLIC_APP_URL);

export const auth = betterAuth({
  secret: env.AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql" }),
  baseURL,
  basePath: "/api/auth",
  advanced: { cookiePrefix: "lms" },
  onAPIError: { errorURL: `${baseURL}/sign-in` },
  socialProviders: google,
  plugins: [
    magicLink({
      expiresIn: 600,
      storeToken: "hashed",
      sendMagicLink: sendSignInEmail,
    }),
  ],
  emailAndPassword: { enabled: false },
  // Counts for Vercel Analytics: every new session is a sign-in, and a new
  // account is also a sign-up. Never throws, so it can't break signing in.
  databaseHooks: {
    user: {
      create: {
        after: async (_user, context) => {
          await trackServerEvent("Sign up", { method: signInMethod(context?.path) });
        },
      },
    },
    session: {
      create: {
        after: async (_session, context) => {
          await trackServerEvent("Sign in", { method: signInMethod(context?.path) });
        },
      },
    },
  },
  trustedOrigins: trustedOrigins(process.env.NODE_ENV, env.NEXT_PUBLIC_APP_URL),
});
