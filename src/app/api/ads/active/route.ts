import { db } from "~/server/db";
export const dynamic = "force-dynamic";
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
    return Response.json(ads, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json([], { headers: { "Cache-Control": "no-store" } });
  }
}
