import { cache } from "react";
import { madeBy } from "~/server/co-makers";
import { db } from "~/server/db";

/**
 * A maker's public profile: their name, picture and live launches. Only
 * people with at least one live launch have a profile. Never includes email.
 */
export const loadMaker = cache(async (id: string) => {
  if (!/^[a-z0-9_-]{1,64}$/i.test(id)) return null;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      image: true,
      createdAt: true,
      makerProfile: {
        select: {
          bio: true,
          website: true,
          x: true,
          github: true,
          linkedin: true,
        },
      },
    },
  });
  if (!user) return null;
  const launches = await db.productLaunch.findMany({
    where: { ...madeBy(id), published: true },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, name: true, tagline: true, logo: true, plan: true },
  });
  if (!launches.length) return null;
  const listings = await db.catalogListing.findMany({
    where: { slug: { in: launches.map((launch) => launch.id) } },
    select: { slug: true, score: true, comments: true, launchedAt: true },
  });
  const byId = new Map(listings.map((listing) => [listing.slug, listing]));
  return {
    ...user,
    launches: launches.map((launch) => ({
      ...launch,
      score: byId.get(launch.id)?.score ?? 0,
      comments: byId.get(launch.id)?.comments ?? 0,
      launchedAt: byId.get(launch.id)?.launchedAt ?? null,
    })),
  };
});
