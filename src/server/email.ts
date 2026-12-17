import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { env } from "~/env";

let client: SESv2Client | undefined;
const HOUR = 60 * 60 * 1000;

function isUsableSender(value: string | undefined): value is string {
  const from = value?.trim();
  if (!from || /[\r\n]/.test(from)) return false;
  const email = /^[^<>]*<([^<>]+)>$/.exec(from)?.[1]?.trim() ?? from;
  return (
    z.email().safeParse(email).success &&
    email.split("@")[1]?.toLowerCase() !== "your-verified-domain.com"
  );
}

export function isEmailSignInConfigured() {
  return isUsableSender(env.AUTH_EMAIL_FROM);
}

/** Sender for notification emails: NOTIFY_EMAIL_FROM, else AUTH_EMAIL_FROM. */
export function notificationSender() {
  if (isUsableSender(env.NOTIFY_EMAIL_FROM)) return env.NOTIFY_EMAIL_FROM;
  if (isUsableSender(env.AUTH_EMAIL_FROM)) return env.AUTH_EMAIL_FROM;
  return null;
}

function ses() {
  return (client ??= new SESv2Client({
    region: env.SES_OUTBOUND_REGION ?? env.AWS_REGION ?? "ap-south-1",
  }));
}

/** Sends one HTML + text email through Amazon SES. Returns the message id. */
export async function sendEmail({
  from,
  to,
  subject,
  html,
  text,
  headers = [],
}: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: { Name: string; Value: string }[];
}) {
  const response = await ses().send(
    new SendEmailCommand({
      ConfigurationSetName: env.SES_CONFIGURATION_SET,
      FromEmailAddress: from,
      Destination: { ToAddresses: [to] },
      Content: {
        Simple: {
          Subject: { Charset: "UTF-8", Data: subject },
          Body: {
            Html: { Charset: "UTF-8", Data: html },
            Text: { Charset: "UTF-8", Data: text },
          },
          ...(headers.length ? { Headers: headers } : {}),
        },
      },
    }),
    { abortSignal: AbortSignal.timeout(10_000) },
  );
  if (!response.MessageId)
    throw new Error("Amazon SES did not accept the email.");
  return response.MessageId;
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
  // Anyone can ask for a link to any address: cap it per address so the
  // form can't be used to flood someone's inbox.
  const { allow } = await import("~/server/rate-limit");
  if (!(await allow(`magic-link:${email.trim().toLowerCase()}`, 5, HOUR)))
    throw new APIError("TOO_MANY_REQUESTS", {
      message: "Too many sign-in links for this address.",
    });

  const response = await ses().send(
    new SendEmailCommand({
      ConfigurationSetName: env.SES_CONFIGURATION_SET,
      FromEmailAddress: env.AUTH_EMAIL_FROM,
      Destination: { ToAddresses: [email] },
      Content: {
        Simple: {
          Subject: { Charset: "UTF-8", Data: "Sign in to GetLaunched" },
          Body: {
            Text: {
              Charset: "UTF-8",
              Data: `Sign in to GetLaunched using this link within 10 minutes:\n\n${url}\n\nIf you didn't request this link, you can ignore this email.`,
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
