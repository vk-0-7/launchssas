import { auth } from "~/lib/auth";
import { adEditInput } from "~/lib/ads";
import { updateAd } from "~/server/ads";

/** Saves changes to one of the signed-in user's ads. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user)
    return Response.json(
      { error: "Sign in to edit your ad." },
      { status: 401 },
    );
  if (!request.headers.get("Content-Type")?.startsWith("application/json"))
    return Response.json({ error: "Send the ad as JSON." }, { status: 415 });
  if (Number(request.headers.get("Content-Length")) > 1450000)
    return Response.json({ error: "Use smaller images." }, { status: 413 });
  const input = adEditInput.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json(
      { error: "Enter your website, product name and tagline." },
      { status: 400 },
    );
  const { id } = await params;
  const result = await updateAd(user.id, id, input.data);
  if (!result.ok)
    return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ ok: true });
}
