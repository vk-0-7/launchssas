import { auth } from "~/lib/auth";
import { recordAdStat } from "~/server/ads";
import { db } from "~/server/db";
import { isBot } from "~/server/stats";

/**
 * Counts a sidebar ad being seen or clicked. Sent with navigator.sendBeacon:
 * /api/ads/<id>/track?event=view. The advertiser's own visits don't count.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const event = new URL(request.url).searchParams.get("event");
  if ((event !== "view" && event !== "click") || !/^[a-z0-9]{1,40}$/i.test(id))
    return new Response(null, { status: 400 });
  // Only count requests from this site's own pages.
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    return new Response(null, { status: 403 });
  if (isBot(request.headers.get("user-agent")))
    return new Response(null, { status: 204 });
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (user) {
    const own = await db.adBooking.count({ where: { id, userId: user.id } });
    if (own) return new Response(null, { status: 204 });
  }
  await recordAdStat(id, event);
  return new Response(null, { status: 204 });
}
