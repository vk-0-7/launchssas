import { magicLink } from "better-auth/plugins";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { env } from "~/env";
import { db } from "~/server/db";
import { sendSignInEmail } from "~/server/email";
import { authBaseURL, trustedOrigins } from "./auth-config";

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
  trustedOrigins: trustedOrigins(process.env.NODE_ENV, env.NEXT_PUBLIC_APP_URL),
});
