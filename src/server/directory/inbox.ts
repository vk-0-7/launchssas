import { wakeWorker } from "~/server/worker-wake";
import { randomBytes, randomInt } from "node:crypto";
import PostalMime from "postal-mime";
import { z } from "zod";
import { db } from "~/server/db";
import { notificationSender, sendEmail } from "~/server/email";
import { allow } from "~/server/rate-limit";
import { AUTH_HOSTS, sameSite } from "./hosts";

export { AUTH_HOSTS, sameSite };

const DAY = 24 * 60 * 60 * 1000;
export const INBOUND_RETENTION_DAYS = 14;

export function inboundDomain() {
  const domain = process.env.INBOUND_EMAIL_DOMAIN?.trim().toLowerCase();
  return domain && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) ? domain : null;
}

export function inboxAddress(token: string) {
  const domain = inboundDomain();
  return domain ? `${token}@${domain}` : null;
}

/** The customer's inbox, created on first use with a random address. */
export async function ensureInbox(userId: string) {
  const existing = await db.listingInbox.findUnique({ where: { userId } });
  if (existing) return existing;
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const token =
    "l" +
    Array.from(
      randomBytes(11),
      (byte) => alphabet[byte % alphabet.length],
    ).join("");
  return db.listingInbox.upsert({
    where: { userId },
    create: { userId, token },
    update: {},
  });
}

export type InboxResult =
  | { ok: true; status: string }
  | {
      ok: false;
      reason:
        | "not_configured"
        | "invalid"
        | "too_soon"
        | "daily_limit"
        | "send_failed";
    };

const emailSchema = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase());

/**
 * Sets where directories should email. "direct" uses the GetLaunched inbox
 * itself (ready at once). "forward" uses the customer's own address, which
 * must forward to the inbox: we send it a test email and mark it verified
 * when the test comes back through the inbox.
 */
export async function setListingEmail(
  userId: string,
  mode: "direct" | "forward",
  email?: string,
): Promise<InboxResult> {
  const inbox = await ensureInbox(userId);
  const address = inboxAddress(inbox.token);
  if (!address) return { ok: false, reason: "not_configured" };
  if (mode === "direct") {
    await db.listingInbox.update({
      where: { userId },
      data: {
        listingEmail: address,
        status: "verified",
        verifiedAt: new Date(),
        verifyCode: null,
      },
    });
    // Directories that needed an email can start now.
    await wakeWorker();
    return { ok: true, status: "verified" };
  }
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success || parsed.data.endsWith("@" + inboundDomain()))
    return { ok: false, reason: "invalid" };
  if (inbox.verifySentAt && Date.now() - inbox.verifySentAt.getTime() < 60_000)
    return { ok: false, reason: "too_soon" };
  // Test emails go to an address the customer typed: cap them per day.
  if (!(await allow(`inbox-test:${userId}`, 5, DAY)))
    return { ok: false, reason: "daily_limit" };
  const code = "LMS-" + randomInt(100000, 1000000);
  await db.listingInbox.update({
    where: { userId },
    data: {
      listingEmail: parsed.data,
      status: "pending",
      verifyCode: code,
      verifySentAt: new Date(),
      verifiedAt: null,
    },
  });
  const from = notificationSender();
  if (!from) return { ok: false, reason: "send_failed" };
  try {
    await sendEmail({
      from,
      to: parsed.data,
      subject: `Forwarding check ${code}`,
      text: `This is GetLaunched checking that ${parsed.data} forwards to your listing inbox. If forwarding works, this email arrives there and your dashboard shows the address as ready. Code: ${code}`,
      html: `<p>This is GetLaunched checking that <b>${parsed.data}</b> forwards to your listing inbox.</p><p>If forwarding works, this email arrives there and your dashboard shows the address as ready.</p><p>Code: <b>${code}</b></p>`,
    });
  } catch {
    return { ok: false, reason: "send_failed" };
  }
  return { ok: true, status: "pending" };
}

/** The email address the agent signs up with, once it can receive mail. */
export async function signupEmail(userId: string) {
  const inbox = await db.listingInbox.findUnique({
    where: { userId },
    select: { status: true, listingEmail: true },
  });
  return inbox?.status === "verified" ? inbox.listingEmail : null;
}

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;
const CODE_CONTEXT = /(code|otp|one[- ]time|verif|confirm|passcode|pin|token)/i;

/** Links from the HTML (href) and the plain text, without duplicates. */
export function extractLinks(text: string, html: string) {
  const links = new Set<string>();
  for (const match of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
    const href = match[1]!.replace(/&amp;/g, "&").trim();
    if (/^https?:\/\//i.test(href)) links.add(href);
  }
  for (const match of text.matchAll(URL_RE))
    links.add(match[0].replace(/[.,;:!?]+$/, ""));
  return [...links].filter((link) => URL.canParse(link)).slice(0, 40);
}

/** Likely one-time codes: 4–10 digit numbers (or LMS codes) near a hint. */
export function extractCodes(subject: string, text: string) {
  const codes = new Set<string>();
  const haystack = subject + "\n" + text;
  for (const match of haystack.matchAll(/\b(?:LMS-)?\d{4,10}\b/g)) {
    const start = Math.max(0, match.index - 80);
    const around = haystack.slice(start, match.index + match[0].length + 40);
    if (CODE_CONTEXT.test(around) || match[0].startsWith("LMS-"))
      codes.add(match[0]);
  }
  for (const match of haystack.matchAll(
    /(?:code|otp)\s*(?:is|:)?\s*([A-Z0-9]{5,8})\b/g,
  ))
    if (/\d/.test(match[1]!)) codes.add(match[1]!);
  return [...codes].slice(0, 10);
}

function domainOf(address: string) {
  return address.split("@")[1]?.toLowerCase().replace(/>$/, "") ?? "";
}

export type InboundMeta = {
  recipients: string[];
  spfPass: boolean;
  dkimPass: boolean;
  virus: boolean;
};

/**
 * Stores a received email for the inbox it was addressed to. Mail for an
 * unknown address, or flagged as a virus, is dropped. Returns what happened.
 */
export async function ingestEmail(raw: string | Uint8Array, meta: InboundMeta) {
  const domain = inboundDomain();
  if (!domain || meta.virus) return "dropped" as const;
  const tokens = meta.recipients
    .map((address) => address.toLowerCase().trim())
    .filter((address) => address.endsWith("@" + domain))
    .map((address) => address.split("@")[0]!);
  if (!tokens.length) return "dropped" as const;
  const inbox = await db.listingInbox.findFirst({
    where: { token: { in: tokens } },
  });
  if (!inbox) return "dropped" as const;

  const mail = await PostalMime.parse(raw);
  const from = (mail.from?.address ?? "").toLowerCase();
  const subject = (mail.subject ?? "").slice(0, 300);
  const html = mail.html ?? "";
  const text = (
    mail.text ??
    html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .slice(0, 20000);
  const messageId =
    mail.messageId?.slice(0, 300) ?? `${from}:${subject}:${Date.now()}`;
  await db.inboundEmail.createMany({
    data: [
      {
        userId: inbox.userId,
        messageId,
        fromAddress: from.slice(0, 254),
        fromDomain: domainOf(from),
        subject,
        text,
        links: extractLinks(text, html),
        codes: extractCodes(subject, text),
        authOk: meta.spfPass || meta.dkimPass,
      },
    ],
    skipDuplicates: true,
  });
  if (
    inbox.status === "pending" &&
    inbox.verifyCode &&
    (subject.includes(inbox.verifyCode) || text.includes(inbox.verifyCode))
  ) {
    await db.listingInbox.update({
      where: { userId: inbox.userId },
      data: { status: "verified", verifiedAt: new Date(), verifyCode: null },
    });
    await wakeWorker();
    return "verified" as const;
  }
  return "stored" as const;
}

/** Recent mail for the customer's setup screen (e.g. Gmail's confirmation). */
export async function recentInboxMail(userId: string) {
  return db.inboundEmail.findMany({
    where: { userId, receivedAt: { gte: new Date(Date.now() - 2 * DAY) } },
    orderBy: { receivedAt: "desc" },
    take: 5,
    select: {
      id: true,
      fromAddress: true,
      subject: true,
      codes: true,
      receivedAt: true,
    },
  });
}

export async function deleteOldInboundEmail(now = new Date()) {
  const { count } = await db.inboundEmail.deleteMany({
    where: {
      receivedAt: {
        lt: new Date(now.getTime() - INBOUND_RETENTION_DAYS * DAY),
      },
    },
  });
  return count;
}

/**
 * Mail from the directory (or one of the auth services directories commonly
 * use) received since `since`, newest first.
 */
export async function directoryMail(
  userId: string,
  domain: string,
  since: Date,
) {
  const rows = await db.inboundEmail.findMany({
    where: { userId, receivedAt: { gte: since } },
    orderBy: { receivedAt: "desc" },
    take: 20,
  });
  const relevant = rows.filter(
    (row) =>
      sameSite(row.fromDomain, domain) ||
      JSON.stringify(row.links).includes(domain) ||
      row.text.toLowerCase().includes(domain.toLowerCase()),
  );
  return relevant.map((row) => ({
    id: row.id,
    from: row.fromAddress,
    subject: row.subject,
    codes: row.codes as string[],
    links: (row.links as string[]).filter((link) => {
      const host = new URL(link).hostname;
      return sameSite(host, domain) || AUTH_HOSTS.test(host);
    }),
    text: row.text.slice(0, 1500),
  }));
}
