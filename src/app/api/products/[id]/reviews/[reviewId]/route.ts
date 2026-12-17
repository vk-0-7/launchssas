import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { deleteReview, replyInput, replyToReview } from "~/server/reviews";

type Params = { params: Promise<{ id: string; reviewId: string }> };

async function signedIn(request: Request) {
  return (await auth.api.getSession({ headers: request.headers }))?.user;
}

/** The author or an admin deletes a review. */
export async function DELETE(request: Request, { params }: Params) {
  const user = await signedIn(request);
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { id, reviewId } = await params;
  const deleted = await deleteReview(id, reviewId, user.id, {
    asAdmin: isAdmin(user),
  });
  return deleted
    ? new Response(null, { status: 204 })
    : Response.json(
        { error: "You can only delete your own review." },
        { status: 404 },
      );
}

/** The maker answers a review. */
export async function PATCH(request: Request, { params }: Params) {
  const user = await signedIn(request);
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const input = (await request.json().catch(() => null)) as {
    reply?: unknown;
  } | null;
  const reply = replyInput.safeParse(input?.reply);
  if (!reply.success)
    return Response.json(
      { error: "Keep your answer under 600 characters." },
      { status: 400 },
    );
  const { id, reviewId } = await params;
  return (await replyToReview(id, reviewId, user.id, reply.data))
    ? Response.json({ ok: true })
    : Response.json(
        { error: "Only the maker can answer reviews." },
        { status: 404 },
      );
}
