import { madeBy } from "~/server/co-makers";
import { refreshCatalog } from "~/server/catalog-refresh";
import { db } from "~/server/db";

/**
 * Follows or unfollows a maker. People can only follow makers with a live
 * launch, and not themselves.
 */
export async function setFollow(
  followerId: string,
  makerId: string,
  on: boolean,
) {
  if (followerId === makerId) return false;
  if (!on) {
    await db.makerFollow.deleteMany({ where: { followerId, makerId } });
    refreshCatalog();
    return true;
  }
  const launch = await db.productLaunch.findFirst({
    where: { ...madeBy(makerId), published: true },
    select: { id: true },
  });
  if (!launch) return false;
  await db.makerFollow.createMany({
    data: [{ followerId, makerId }],
    skipDuplicates: true,
  });
  refreshCatalog();
  return true;
}

export async function followState(makerId: string, viewerId?: string) {
  const [followers, mine] = await Promise.all([
    db.makerFollow.count({ where: { makerId } }),
    viewerId
      ? db.makerFollow.findUnique({
          where: { followerId_makerId: { followerId: viewerId, makerId } },
          select: { makerId: true },
        })
      : null,
  ]);
  return { followers, following: !!mine };
}
