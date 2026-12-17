import { createVerify, X509Certificate } from "node:crypto";
import { z } from "zod";

/** An Amazon SNS HTTP(S) delivery. */
export const snsMessage = z.object({
  Type: z.enum([
    "Notification",
    "SubscriptionConfirmation",
    "UnsubscribeConfirmation",
  ]),
  MessageId: z.string(),
  TopicArn: z.string(),
  Message: z.string(),
  Timestamp: z.string(),
  SignatureVersion: z.enum(["1", "2"]),
  Signature: z.string(),
  SigningCertURL: z.string(),
  Subject: z.string().optional(),
  Token: z.string().optional(),
  SubscribeURL: z.string().optional(),
});
export type SnsMessage = z.infer<typeof snsMessage>;

/** SNS endpoints only live on sns.<region>.amazonaws.com over HTTPS. */
export function isSnsUrl(value: string | undefined) {
  if (!value || !URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    /^sns\.[a-z0-9-]+\.amazonaws\.com(\.cn)?$/.test(url.hostname)
  );
}

/** The exact string SNS signs, per the AWS documentation. */
export function stringToSign(message: SnsMessage) {
  const keys =
    message.Type === "Notification"
      ? ["Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"]
      : [
          "Message",
          "MessageId",
          "SubscribeURL",
          "Timestamp",
          "Token",
          "TopicArn",
          "Type",
        ];
  let out = "";
  for (const key of keys) {
    const value = message[key as keyof SnsMessage];
    if (value === undefined) continue;
    out += `${key}\n${value}\n`;
  }
  return out;
}

const certificates = new Map<string, string>();

async function certificate(url: string) {
  const cached = certificates.get(url);
  if (cached) return cached;
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error("Could not fetch the SNS certificate.");
  const pem = await response.text();
  new X509Certificate(pem); // throws if it isn't a certificate
  certificates.set(url, pem);
  return pem;
}

/**
 * Verifies an SNS message's signature and that it came from the expected
 * topic. `fetchCert` is replaceable for tests.
 */
export async function verifySns(
  message: SnsMessage,
  topicArn: string,
  fetchCert: (url: string) => Promise<string> = certificate,
) {
  if (message.TopicArn !== topicArn) return false;
  if (!isSnsUrl(message.SigningCertURL)) return false;
  const age = Date.now() - Date.parse(message.Timestamp);
  if (!(age < 60 * 60 * 1000 && age > -5 * 60 * 1000)) return false;
  try {
    const pem = await fetchCert(message.SigningCertURL);
    return createVerify(
      message.SignatureVersion === "2" ? "RSA-SHA256" : "RSA-SHA1",
    )
      .update(stringToSign(message), "utf8")
      .verify(pem, message.Signature, "base64");
  } catch {
    return false;
  }
}

/** The SES "Received" notification inside an SNS message. */
export const sesReceived = z.object({
  notificationType: z.literal("Received"),
  receipt: z.object({
    recipients: z.array(z.string()),
    spfVerdict: z.object({ status: z.string() }).optional(),
    dkimVerdict: z.object({ status: z.string() }).optional(),
    virusVerdict: z.object({ status: z.string() }).optional(),
    action: z.object({ type: z.string(), encoding: z.string().optional() }),
  }),
  content: z.string().optional(),
});
