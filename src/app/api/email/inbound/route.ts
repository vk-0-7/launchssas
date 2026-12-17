import { ingestEmail } from "~/server/directory/inbox";
import {
  isSnsUrl,
  sesReceived,
  snsMessage,
  verifySns,
} from "~/server/directory/sns";

export const maxDuration = 30;

/**
 * Receives email from Amazon SES (receipt rule → SNS topic → this URL).
 * Every message is signature-checked and must come from SES_INBOUND_TOPIC_ARN.
 */
export async function POST(request: Request) {
  const topic = process.env.SES_INBOUND_TOPIC_ARN;
  if (!topic)
    return new Response("Inbound email isn’t set up.", { status: 503 });
  const body = await request.text();
  if (body.length > 400_000) return new Response(null, { status: 413 });
  const parsed = snsMessage.safeParse(
    (() => {
      try {
        return JSON.parse(body) as unknown;
      } catch {
        return null;
      }
    })(),
  );
  if (!parsed.success) return new Response(null, { status: 400 });
  const message = parsed.data;
  if (!(await verifySns(message, topic)))
    return new Response(null, { status: 403 });

  if (message.Type === "SubscriptionConfirmation") {
    if (!isSnsUrl(message.SubscribeURL))
      return new Response(null, { status: 400 });
    const confirmed = await fetch(message.SubscribeURL!, {
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    return new Response(null, { status: confirmed?.ok ? 200 : 502 });
  }
  if (message.Type !== "Notification")
    return new Response(null, { status: 200 });

  const notification = sesReceived.safeParse(
    (() => {
      try {
        return JSON.parse(message.Message) as unknown;
      } catch {
        return null;
      }
    })(),
  );
  // Other notifications (e.g. AMAZON_SES_SETUP_NOTIFICATION) are acknowledged.
  if (!notification.success || !notification.data.content)
    return new Response(null, { status: 200 });
  const { receipt, content } = notification.data;
  const raw =
    receipt.action.encoding === "BASE64"
      ? new Uint8Array(Buffer.from(content, "base64"))
      : content;
  await ingestEmail(raw, {
    recipients: receipt.recipients,
    spfPass: receipt.spfVerdict?.status === "PASS",
    dkimPass: receipt.dkimVerdict?.status === "PASS",
    virus: receipt.virusVerdict?.status === "FAIL",
  });
  return new Response(null, { status: 200 });
}
