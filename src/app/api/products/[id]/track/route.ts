import { isBot, recordStat } from "~/server/stats";

/**
 * Counts a page view or a "Visit website" click. Sent with
 * navigator.sendBeacon from the product page: /api/products/<id>/track?event=view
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
  if (!isBot(request.headers.get("user-agent"))) await recordStat(id, event);
  return new Response(null, { status: 204 });
}
