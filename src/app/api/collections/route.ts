import { z } from "zod";
import { auth } from "~/lib/auth";
import {
  collectionInput,
  createCollection,
  myCollections,
  setInCollection,
} from "~/server/collections";

async function signedIn(request: Request) {
  return (await auth.api.getSession({ headers: request.headers }))?.user;
}

/** The signed-in person's lists; with ?productId, which ones hold it. */
export async function GET(request: Request) {
  const user = await signedIn(request);
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });
  const productId = new URL(request.url).searchParams.get("productId");
  return Response.json({
    collections: await myCollections(user.id, productId ?? undefined),
  });
}

/** Makes a list, and adds a product to it when one is given. */
export async function POST(request: Request) {
  const user = await signedIn(request);
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const input = collectionInput
    .extend({ productId: z.string().max(40).optional() })
    .safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json(
      { error: "Give the list a name of up to 60 characters." },
      { status: 400 },
    );
  const { productId, ...data } = input.data;
  const list = await createCollection(user.id, data);
  if (!list)
    return Response.json(
      { error: "You have the most lists allowed. Delete one first." },
      { status: 409 },
    );
  if (productId) await setInCollection(user.id, list.id, productId, true);
  return Response.json({ id: list.id });
}
