import { cache } from "react";
import { categoryFor } from "~/config/categories";
import { readDetails } from "~/lib/launch";
import { db } from "~/server/db";
import { categoryRows } from "~/server/listings";

/** What the compare and alternatives pages show about a live launch. */
export type ProductFacts = {
  id: string;
  name: string;
  tagline: string;
  logo: string;
  category: { slug: string; name: string };
  pricing: string;
  price: string;
  platforms: string[];
  audience: string;
  score: number;
  comments: number;
  rating: { average: number; count: number } | null;
  launchedAt: Date | null;
  featured: boolean;
};

/** Alternatives pages are indexed only with at least this many. */
export const MIN_ALTERNATIVES = 3;
const MAX_ALTERNATIVES = 20;
const ID = /^[a-z0-9]{1,40}$/i;

/** Facts for live launches, in the order of `ids`; unknown or hidden ones are left out. */
export async function productFacts(ids: string[]): Promise<ProductFacts[]> {
  const wanted = ids.filter((id) => ID.test(id));
  if (!wanted.length) return [];
  const [listings, launches, ratings] = await Promise.all([
    db.catalogListing.findMany({
      where: { slug: { in: wanted }, kind: "product", sample: false },
      select: {
        slug: true,
        name: true,
        description: true,
        icon: true,
        category: true,
        score: true,
        comments: true,
        launchedAt: true,
        featured: true,
      },
    }),
    db.productLaunch.findMany({
      where: { id: { in: wanted }, published: true },
      select: { id: true, details: true },
    }),
    db.productReview.groupBy({
      by: ["productId"],
      where: { productId: { in: wanted } },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);
  const details = new Map(launches.map((l) => [l.id, readDetails(l.details)]));
  const rated = new Map(ratings.map((r) => [r.productId, r]));
  const byId = new Map(listings.map((listing) => [listing.slug, listing]));
  return wanted.flatMap((id) => {
    const listing = byId.get(id);
    const detail = details.get(id);
    if (!listing || !detail) return [];
    const category = categoryFor(listing.category);
    const rating = rated.get(id);
    return [
      {
        id,
        name: listing.name,
        tagline: listing.description,
        logo: listing.icon,
        category: { slug: category.slug, name: category.name },
        pricing: detail.pricing,
        price: detail.price,
        platforms: detail.platforms,
        audience: detail.audience,
        score: listing.score,
        comments: listing.comments,
        rating: rating?._count._all
          ? {
              average: Math.round((rating._avg.rating ?? 0) * 10) / 10,
              count: rating._count._all,
            }
          : null,
        launchedAt: listing.launchedAt,
        featured: listing.featured,
      },
    ];
  });
}

/** A live launch and the other launches in its category, most upvoted first. */
export const alternativesFor = cache(async (id: string) => {
  const [product] = await productFacts([id]);
  if (!product) return null;
  const rows = (await categoryRows(product.category.slug)).filter(
    (row) => row.id !== id,
  );
  // Earlier or later launches of the same website aren't alternatives.
  const sites = await db.productLaunch.findMany({
    where: { id: { in: [id, ...rows.map((row) => row.id)] } },
    select: { id: true, siteKey: true },
  });
  const siteOf = new Map(sites.map((row) => [row.id, row.siteKey]));
  const others = rows
    .filter((row) => siteOf.get(row.id) !== siteOf.get(id))
    .slice(0, MAX_ALTERNATIVES)
    .map((row) => row.id);
  return { product, alternatives: await productFacts(others) };
});

/** The canonical order of a compare URL, so A vs B and B vs A are one page. */
export function comparePath(a: string, b: string) {
  const [first, second] = a < b ? [a, b] : [b, a];
  return `/compare/${first}/${second}`;
}
