import { z } from "zod";
import { auth } from "~/lib/auth";
import { deleteAccount } from "~/server/account";

const ERRORS = {
  refund_due:
    "We still owe you a refund. You can delete your account once it has been paid.",
  payment_pending:
    "A payment you started is still being confirmed. Please try again in an hour.",
  submitting:
    "We’re submitting your product to a directory right now. Please try again in a few minutes.",
  ad_cancel_failed:
    "We couldn’t cancel your ad subscription, so nothing was deleted. Please try again.",
};

/** Permanently deletes the signed-in person's account. */
export async function DELETE(request: Request) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Send JSON." }, { status: 415 });
  const input = z
    .object({ confirm: z.literal("DELETE") })
    .safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Type DELETE to confirm." }, { status: 400 });
  const result = await deleteAccount(user.id);
  return result === "deleted"
    ? Response.json({ ok: true })
    : Response.json(
        { error: ERRORS[result] },
        { status: result === "ad_cancel_failed" ? 502 : 409 },
      );
}
