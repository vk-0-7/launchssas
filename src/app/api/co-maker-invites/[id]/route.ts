import { z } from "zod";
import { auth } from "~/lib/auth";
import { answerInvite } from "~/server/co-makers";

const body = z.object({ accept: z.boolean() });

/**
 * Accepts or declines a co-maker invite sent to the signed-in email. Declining
 * an accepted invite leaves the launch.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Invalid request." }, { status: 400 });
  if (!(await answerInvite(user, (await params).id, input.data.accept)))
    return Response.json({ error: "Invite not found." }, { status: 404 });
  return Response.json({ ok: true });
}
