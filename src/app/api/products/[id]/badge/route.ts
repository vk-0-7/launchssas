import { unstable_cache } from "next/cache";
import { badgeSvg, finalWeekRank } from "~/server/badge";
import { db } from "~/server/db";

/**
 * The embeddable "Featured on GetLaunched" badge for a live launch:
 * /api/products/<id>/badge?theme=light|dark
 */
/**
 * Badges are embedded on makers' sites and viewed all day; each cache miss used
 * to query the database, which kept Neon from ever sleeping. The score and rank
 * are now kept for 6 hours per product, and the CDN serves the image for an hour.
 */
const badgeData = unstable_cache(
  async (id: string) => {
    const product = await db.productLaunch.findFirst({
      where: { id, published: true },
      select: { id: true },
    });
    if (!product) return null;
    const [listing, rank] = await Promise.all([
      db.catalogListing.findUnique({
        where: { slug: id },
        select: { score: true },
      }),
      finalWeekRank(id),
    ]);
    return { score: listing?.score ?? 0, rank };
  },
  ["product-badge"],
  { revalidate: 6 * 60 * 60 },
);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const data = /^[a-z0-9]{1,40}$/i.test(id) ? await badgeData(id) : null;
  if (!data) return new Response("Not found", { status: 404 });
  const theme =
    new URL(request.url).searchParams.get("theme") === "dark"
      ? "dark"
      : "light";
  const { score, rank } = data;
  return new Response(badgeSvg({ score, rank, theme }), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      // Shown on other sites: cache, and never run anything inside it.
      "cache-control":
        "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      "content-security-policy":
        "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
      "x-content-type-options": "nosniff",
      "access-control-allow-origin": "*",
    },
  });
}
