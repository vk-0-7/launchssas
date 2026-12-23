import { db } from "~/server/db";
/**
 * The ads running now, for the home page. Cached for 10 minutes so visitors
 * don't each wake the database; a paid, renewed or edited ad drops the
 * cache (refreshActiveAds). An ad whose week ran out can show up to 10
 * minutes longer.
 */
export const revalidate = 600;
export async function GET() {
  try {
    const ads = await db.adBooking.findMany({
      where: {
        status: { in: ["active", "past_due"] },
        paidUntil: { gt: new Date() },
      },
      select: {
        id: true,
        website: true,
        name: true,
        tagline: true,
        logo: true,
        previewImage: true,
        slot: true,
      },
      orderBy: { createdAt: "asc" },
    });
    return Response.json(ads);
  } catch {
    return Response.json([], { headers: { "Cache-Control": "no-store" } });
  }
}
