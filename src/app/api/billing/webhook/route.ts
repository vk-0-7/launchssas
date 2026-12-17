import { dodo } from "~/server/dodo";
import { env } from "~/env";
import { after } from "next/server";
import { handleDodoEvent } from "~/server/dodo-events";
import { deliverPendingEmails } from "~/server/email-notifications";
export async function POST(req: Request) {
  if (!env.DODO_PAYMENTS_WEBHOOK_KEY || !env.DODO_PAYMENTS_API_KEY)
    return new Response(null, { status: 503 });
  let event;
  try {
    event = dodo().webhooks.unwrap(await req.text(), {
      headers: Object.fromEntries(req.headers),
    });
  } catch {
    return new Response(null, { status: 401 });
  }
  try {
    await handleDodoEvent(event, req.headers.get("webhook-id")!);
    // Sends any email the event queued (e.g. a directory order's next step).
    after(() => deliverPendingEmails());
    return Response.json({ received: true });
  } catch {
    return new Response(null, { status: 500 });
  }
}
