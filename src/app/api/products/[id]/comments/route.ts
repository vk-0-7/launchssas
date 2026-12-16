import { auth } from "~/lib/auth";
import { after } from "next/server";
import { addComment, commentBody, commentId } from "~/server/engagement";
import { deliverPendingEmails } from "~/server/email-notifications";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user)
    return Response.json({ error: "Sign in to comment." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json(
      { error: "Send the comment as JSON." },
      { status: 415 },
    );
  const input = (await request.json().catch(() => null)) as {
    body?: unknown;
    replyTo?: unknown;
  } | null;
  const body = commentBody.safeParse(input?.body);
  const replyTo =
    input?.replyTo === undefined || input.replyTo === null
      ? { success: true as const, data: undefined }
      : commentId.safeParse(input.replyTo);
  if (!replyTo.success)
    return Response.json({ error: "Invalid reply." }, { status: 400 });
  if (!body.success)
    return Response.json(
      { error: "Write a comment of up to 1,000 characters." },
      { status: 400 },
    );
  const result = await addComment(
    (await params).id,
    user.id,
    body.data,
    replyTo.data,
  );
  if (!result.ok)
    return result.reason === "not_found"
      ? Response.json({ error: "Product not found." }, { status: 404 })
      : result.reason === "parent_not_found"
        ? Response.json(
            { error: "That comment was deleted, so you can’t reply to it." },
            { status: 404 },
          )
        : Response.json(
            {
              error: "You’re commenting too fast. Try again in a few minutes.",
            },
            { status: 429 },
          );
  after(() => deliverPendingEmails());
  return Response.json(
    {
      comment: {
        ...result.comment,
        author: { id: user.id, name: user.name, image: user.image ?? null },
      },
    },
    { status: 201 },
  );
}
