import { db } from "~/server/db";
export async function publish(id: string, eventId?: string) {
  return db.$transaction(async (tx) => {
    const product = await tx.productLaunch.update({
      where: { id },
      data: { published: true, eventId },
    });
    const details = product.details as { category: string; pricing: string };
    const existing = await tx.catalogListing.findUnique({
      where: { slug: id },
      select: { launchedAt: true },
    });
    const launchedAt = existing?.launchedAt ?? new Date();
    await tx.catalogListing.upsert({
      where: { slug: id },
      update: { launchedAt },
      create: {
        slug: id,
        launchedAt,
        kind: "product",
        name: product.name,
        website: product.website,
        description: product.tagline,
        category: details.category || "Other",
        pricing: details.pricing || null,
        icon: product.logo,
        tone: "orange",
        score: 0,
        featured: product.plan !== "Free",
      },
    });
  });
}
