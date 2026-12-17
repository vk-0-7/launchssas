import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "~/lib/auth";
import {
  ensureInbox,
  inboxAddress,
  recentInboxMail,
  setListingEmail,
} from "~/server/directory/inbox";

async function state(userId: string) {
  const inbox = await ensureInbox(userId);
  return {
    address: inboxAddress(inbox.token),
    listingEmail: inbox.listingEmail,
    status: inbox.status,
    verifySentAt: inbox.verifySentAt,
    mail: (await recentInboxMail(userId)).map((mail) => ({
      ...mail,
      codes: mail.codes as string[],
    })),
  };
}

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json(await state(session.user.id), {
    headers: { "Cache-Control": "no-store" },
  });
}

const input = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("direct") }),
  z.strictObject({ mode: z.literal("forward"), email: z.string().max(254) }),
]);

const MESSAGES = {
  not_configured: [503, "Listing inboxes aren’t set up yet. Please try later."],
  invalid: [400, "Enter a valid email address on your own domain."],
  too_soon: [429, "Wait a minute before sending another test email."],
  daily_limit: [
    429,
    "You’ve sent 5 test emails today. Contact us if forwarding still isn’t working.",
  ],
  send_failed: [502, "The test email couldn’t be sent. Try again shortly."],
} as const;

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: MESSAGES.invalid[1] }, { status: 400 });
  const result = await setListingEmail(
    session.user.id,
    parsed.data.mode,
    parsed.data.mode === "forward" ? parsed.data.email : undefined,
  );
  if (!result.ok) {
    const [status, error] = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(await state(session.user.id));
}
