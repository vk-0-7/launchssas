import { auth } from "~/lib/auth";
import { setVote } from "~/server/engagement";

type Context = { params: Promise<{ id: string }> };

async function change(request: Request, { params }: Context, voted: boolean) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user)
    return Response.json({ error: "Sign in to upvote." }, { status: 401 });
  const result = await setVote((await params).id, user.id, voted);
  if (!result)
    return Response.json({ error: "Product not found." }, { status: 404 });
  return Response.json(result);
}

/** Upvote. Repeating it is harmless. */
export function PUT(request: Request, context: Context) {
  return change(request, context, true);
}

/** Remove the upvote. Repeating it is harmless. */
export function DELETE(request: Request, context: Context) {
  return change(request, context, false);
}
