import { auth } from "~/lib/auth";
import { markNotificationsRead } from "~/server/engagement";

/** Marks all of the signed-in user's notifications as read. */
export async function POST(request: Request) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  return Response.json({ marked: await markNotificationsRead(user.id) });
}
