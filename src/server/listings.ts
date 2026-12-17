import type { Prisma } from "@prisma/client";
import { cache } from "react";
import { categoryFor } from "~/config/categories";
import { launchWeek, WEEK_MS } from "~/lib/launch-week";
import { db } from "~/server/db";
import { promoteDueLaunches } from "~/server/schedule";

/** A live launch as the public list pages show it. */
export type LaunchRow = {
  id: string;
  name: string;
  tagline: string;
  logo: string;
  score: number;
  comments: number;
  launchedAt: Date | null;
  featured: boolean;
  category: string;
};

const select = {
  slug: true,
  name: true,
  description: true,
  icon: true,
  score: true,
  comments: true,
  launchedAt: true,
  featured: true,
  category: true,
} satisfies Prisma.CatalogListingSelect;

type Listing = Prisma.CatalogListingGetPayload<{ select: typeof select }>;

export const toRow = (listing: Listing): LaunchRow => ({
  id: listing.slug,
  name: listing.name,
  tagline: listing.description,
  logo: listing.icon,
  score: listing.score,
  comments: listing.comments,
  launchedAt: listing.launchedAt,
  featured: listing.featured,
  category: categoryFor(listing.category).name,
});

/** Live, real launches (sample products and hidden launches excluded). */
const LIVE = { kind: "product", sample: false } as const;

export async function launchRows(
  where: Prisma.CatalogListingWhereInput = {},
  options: {
    take?: number;
    orderBy?: Prisma.CatalogListingOrderByWithRelationInput[];
  } = {},
) {
  await promoteDueLaunches();
  const listings = await db.catalogListing.findMany({
    where: { ...LIVE, ...where },
    orderBy: options.orderBy ?? [{ score: "desc" }, { launchedAt: "desc" }],
    take: options.take ?? 100,
    select,
  });
  return listings.map(toRow);
}

/** Every live launch in a category, most upvoted first. */
export const categoryRows = cache(async (slug: string) => {
  await promoteDueLaunches();
  const listings = await db.catalogListing.findMany({
    where: LIVE,
    orderBy: [{ score: "desc" }, { launchedAt: "desc" }],
    select,
  });
  return listings
    .filter((listing) => categoryFor(listing.category).slug === slug)
    .map(toRow);
});

/** How many live launches each category has, by slug. */
export const categoryCounts = cache(async () => {
  await promoteDueLaunches();
  const groups = await db.catalogListing.groupBy({
    by: ["category"],
    where: LIVE,
    _count: { _all: true },
  });
  const counts = new Map<string, number>();
  for (const group of groups) {
    const slug = categoryFor(group.category).slug;
    counts.set(slug, (counts.get(slug) ?? 0) + group._count._all);
  }
  return counts;
});

/**
 * The top 3 of every finished launch week, newest week first. Same order as
 * the weekly board and the badge: featured launches first, then upvotes.
 */
export async function weeklyWinners(weeks = 52, now = Date.now()) {
  const thisWeek = launchWeek(now);
  await promoteDueLaunches();
  const listings = await db.catalogListing.findMany({
    where: {
      ...LIVE,
      launchedAt: {
        gte: new Date(thisWeek - weeks * WEEK_MS),
        lt: new Date(thisWeek),
      },
    },
    orderBy: [{ featured: "desc" }, { score: "desc" }, { name: "asc" }],
    select,
  });
  const byWeek = new Map<number, LaunchRow[]>();
  for (const listing of listings) {
    const week = launchWeek(listing.launchedAt!);
    const rows = byWeek.get(week) ?? [];
    if (rows.length < 3) rows.push(toRow(listing));
    byWeek.set(week, rows);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => b - a)
    .map(([week, rows]) => ({ week, rows }));
}

/** Up to `take` other live launches in the same category, most upvoted first. */
export async function similarRows(id: string, slug: string, take = 4) {
  const rows = await categoryRows(slug);
  return rows.filter((row) => row.id !== id).slice(0, take);
}
