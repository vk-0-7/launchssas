import { after } from "next/server";
import { auth } from "~/lib/auth";
import {
  coMakerInvites,
  inviteCoMaker,
  inviteInput,
  MAX_CO_MAKERS,
} from "~/server/co-makers";
import { deliverPendingEmails } from "~/server/email-notifications";

type Params = { params: Promise<{ id: string }> };

const ERRORS = {
  not_found: ["Launch not found.", 404],
  self: ["You’re already the maker of this launch.", 400],
  full: [`A launch can have up to ${MAX_CO_MAKERS} co-makers.`, 409],
  exists: ["That person is already invited.", 409],
  rate_limited: ["You’ve sent a lot of invites today. Try tomorrow.", 429],
} as const;

/** The owner invites a co-maker by email. */
export async function POST(request: Request, { params }: Params) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const input = inviteInput.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Enter a valid email." }, { status: 400 });
  const id = (await params).id;
  const result = await inviteCoMaker(user.id, id, input.data.email);
  if (!result.ok) {
    const [error, status] = ERRORS[result.reason];
    return Response.json({ error }, { status });
  }
  after(() => deliverPendingEmails());
  return Response.json({ invites: await coMakerInvites(id) });
}
