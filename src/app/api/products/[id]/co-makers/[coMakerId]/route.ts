import { auth } from "~/lib/auth";
import { coMakerInvites, removeCoMaker } from "~/server/co-makers";

type Params = { params: Promise<{ id: string; coMakerId: string }> };

/** The owner takes back an invite or removes a co-maker. */
export async function DELETE(request: Request, { params }: Params) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { id, coMakerId } = await params;
  if (!(await removeCoMaker(user.id, id, coMakerId)))
    return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ invites: await coMakerInvites(id) });
}
