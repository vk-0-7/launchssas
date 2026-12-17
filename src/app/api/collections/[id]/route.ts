import { auth } from "~/lib/auth";
import {
  collectionPatch,
  deleteCollection,
  updateCollection,
} from "~/server/collections";

type Params = { params: Promise<{ id: string }> };

async function signedIn(request: Request) {
  return (await auth.api.getSession({ headers: request.headers }))?.user;
}

/** Renames a list or makes it public or private. */
export async function PATCH(request: Request, { params }: Params) {
  const user = await signedIn(request);
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const patch = collectionPatch.safeParse(
    await request.json().catch(() => null),
  );
  if (!patch.success)
    return Response.json({ error: "Check the name." }, { status: 400 });
  return (await updateCollection(user.id, (await params).id, patch.data))
    ? Response.json({ ok: true })
    : Response.json({ error: "List not found." }, { status: 404 });
}

export async function DELETE(request: Request, { params }: Params) {
  const user = await signedIn(request);
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });
  return (await deleteCollection(user.id, (await params).id))
    ? new Response(null, { status: 204 })
    : Response.json({ error: "List not found." }, { status: 404 });
}
