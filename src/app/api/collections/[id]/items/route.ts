import { z } from "zod";
import { auth } from "~/lib/auth";
import { setInCollection } from "~/server/collections";

const body = z.object({ productId: z.string().max(40), on: z.boolean() });

/** Adds a product to a list or takes it out. The id "saved" is the Saved list. */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user)
    return Response.json(
      { error: "Sign in to save products." },
      { status: 401 },
    );
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Invalid request." }, { status: 400 });
  const result = await setInCollection(
    user.id,
    (await params).id,
    input.data.productId,
    input.data.on,
  );
  if (result.ok) return Response.json({ ok: true });
  return result.reason === "full"
    ? Response.json({ error: "This list is full." }, { status: 409 })
    : Response.json({ error: "Not found." }, { status: 404 });
}
