import { auth } from "~/lib/auth";
import { listNotifications } from "~/server/engagement";

export const dynamic = "force-dynamic";

/** The signed-in user's newest notifications and unread count. */
export async function GET(request: Request) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  return Response.json(await listNotifications(user.id), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
