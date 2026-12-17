import { z } from "zod";
import { auth } from "~/lib/auth";
import { followState, setFollow } from "~/server/follows";

const body = z.object({ on: z.boolean() });

/** Follows or unfollows a maker. */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user)
    return Response.json(
      { error: "Sign in to follow makers." },
      { status: 401 },
    );
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Invalid request." }, { status: 400 });
  const makerId = (await params).id;
  if (!(await setFollow(user.id, makerId, input.data.on)))
    return Response.json(
      { error: "You can’t follow this account." },
      { status: 400 },
    );
  return Response.json(await followState(makerId, user.id));
}
