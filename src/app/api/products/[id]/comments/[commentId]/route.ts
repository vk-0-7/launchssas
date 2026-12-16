import { auth } from "~/lib/auth";
import { deleteComment } from "~/server/engagement";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; commentId: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { id, commentId } = await params;
  const result = await deleteComment(id, commentId, user.id);
  if (result === "not_found")
    return Response.json({ error: "Comment not found." }, { status: 404 });
  if (result === "forbidden")
    return Response.json(
      { error: "You can only delete your own comments." },
      { status: 403 },
    );
  return new Response(null, { status: 204 });
}
