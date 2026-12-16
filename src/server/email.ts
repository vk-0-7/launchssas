import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { z } from "zod";
import { env } from "~/env";

let client: SESv2Client | undefined;

export function isEmailSignInConfigured() {
  const from = env.AUTH_EMAIL_FROM?.trim();
  if (!from || /[\r\n]/.test(from)) return false;
  const email = /^[^<>]*<([^<>]+)>$/.exec(from)?.[1]?.trim() ?? from;
  return (
    z.email().safeParse(email).success &&
    email.split("@")[1]?.toLowerCase() !== "your-verified-domain.com"
  );
}

/** Uses the same SES region and credential chain as email-workspace. */
export async function sendSignInEmail({
  email,
  url,
}: {
  email: string;
  url: string;
}) {
  if (!isEmailSignInConfigured()) {
    throw new Error("Email sign-in is unavailable.");
  }

  client ??= new SESv2Client({
    region: env.SES_OUTBOUND_REGION ?? env.AWS_REGION ?? "ap-south-1",
  });

  const response = await client.send(
    new SendEmailCommand({
      ConfigurationSetName: env.SES_CONFIGURATION_SET,
      FromEmailAddress: env.AUTH_EMAIL_FROM,
      Destination: { ToAddresses: [email] },
      Content: {
        Simple: {
          Subject: { Charset: "UTF-8", Data: "Sign in to ListMySaaS" },
          Body: {
            Text: {
              Charset: "UTF-8",
              Data: `Sign in to ListMySaaS using this link within 10 minutes:\n\n${url}\n\nIf you didn't request this link, you can ignore this email.`,
            },
          },
        },
      },
    }),
    { abortSignal: AbortSignal.timeout(10_000) },
  );

  if (!response.MessageId) {
    throw new Error("Amazon SES did not accept the sign-in email.");
  }
}
