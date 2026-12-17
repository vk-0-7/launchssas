import { badgeSvg, finalWeekRank } from "~/server/badge";
import { db } from "~/server/db";

/**
 * The embeddable "Featured on GetLaunched" badge for a live launch:
 * /api/products/<id>/badge?theme=light|dark
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const product = /^[a-z0-9]{1,40}$/i.test(id)
    ? await db.productLaunch.findFirst({
        where: { id, published: true },
        select: { id: true },
      })
    : null;
  if (!product) return new Response("Not found", { status: 404 });
  const theme =
    new URL(request.url).searchParams.get("theme") === "dark"
      ? "dark"
      : "light";
  const [listing, rank] = await Promise.all([
    db.catalogListing.findUnique({
      where: { slug: id },
      select: { score: true },
    }),
    finalWeekRank(id),
  ]);
  return new Response(badgeSvg({ score: listing?.score ?? 0, rank, theme }), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      // Shown on other sites: cache, and never run anything inside it.
      "cache-control":
        "public, max-age=900, s-maxage=900, stale-while-revalidate=86400",
      "content-security-policy":
        "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
      "x-content-type-options": "nosniff",
      "access-control-allow-origin": "*",
    },
  });
}
