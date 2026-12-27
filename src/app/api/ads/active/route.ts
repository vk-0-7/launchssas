import { cachedAds } from "~/server/catalog-cache";

export const dynamic = "force-dynamic";

/**
 * The ads running now, for the home page. The list is cached (see
 * catalog-cache) so visitors don't each wake the database; an ad whose time
 * ran out since is left out here.
 */
export async function GET() {
  try {
    const now = Date.now();
    const ads = (await cachedAds()).filter(
      (ad) => ad.paidUntil && ad.paidUntil.getTime() > now,
    );
    return Response.json(ads.map(({ paidUntil: _paidUntil, ...ad }) => ad));
  } catch {
    return Response.json([], { headers: { "Cache-Control": "no-store" } });
  }
}
