import { unstable_cache } from "next/cache";
import { activeDeals } from "~/server/deals";
import { listPosts, morePosts, postBySlug } from "~/server/blog";
import { pack, unpack } from "~/server/cache-pack";
import { loadCatalog, readCatalog, readUpcoming } from "~/server/catalog";
import { CATALOG_TAG } from "~/server/catalog-refresh";
import { alternativesFor, productFacts } from "~/server/compare";
import { db } from "~/server/db";
import { followState } from "~/server/follows";
import {
  categoryCounts,
  categoryRows,
  launchRows,
  weeklyWinners,
} from "~/server/listings";
import { loadMaker } from "~/server/makers";
import { readProductPage } from "~/server/product-page";

/**
 * Public pages used to query the database for every visitor and crawler,
 * which kept Neon awake. What they show is cached here for everyone and
 * dropped whenever something public changes (refreshCatalog). Pages can still
 * re-render hourly: they read this cache, not the database. A failed read is
 * never cached.
 */
const TTL_SECONDS = 6 * 60 * 60;

/** Changes at 00:00 UTC, when launch weeks start and deals end. */
const today = () => new Date().toISOString().slice(0, 10);

function cachedPublic<A extends (string | number)[], R>(
  name: string,
  read: (...args: A) => Promise<R>,
) {
  const run = unstable_cache(
    async (_day: string, ...args: A) => pack(await read(...args)),
    ["public", name],
    { revalidate: TTL_SECONDS, tags: [CATALOG_TAG] },
  );
  return async (...args: A) => unpack(await run(today(), ...args)) as R;
}

const products = cachedPublic("products", () => readCatalog("product"));
const directories = cachedPublic("directories", () => readCatalog("directory"));
const upcoming = cachedPublic("upcoming", readUpcoming);

/** Falls back to the uncached read, which has defaults for a failed query. */
export const loadCachedProducts = () =>
  products().catch(() => loadCatalog("product"));
export const loadCachedDirectories = () =>
  directories().catch(() => loadCatalog("directory"));
export const loadCachedUpcoming = (until: number) =>
  upcoming(until).catch(() => []);

export const cachedTopRows = cachedPublic("top", () =>
  launchRows(
    {},
    { take: 100, orderBy: [{ score: "desc" }, { launchedAt: "desc" }] },
  ),
);
export const cachedUpcomingRows = cachedPublic("upcoming-rows", () =>
  launchRows(
    { kind: "upcoming-product" },
    {
      take: 500,
      orderBy: [{ launchedAt: "asc" }, { featured: "desc" }, { name: "asc" }],
    },
  ),
);
export const cachedCategoryRows = cachedPublic("category", (slug: string) =>
  categoryRows(slug),
);
export const cachedCategoryCounts = cachedPublic("category-counts", () =>
  categoryCounts(),
);
export const cachedWinners = cachedPublic("winners", (weeks: number) =>
  weeklyWinners(weeks),
);
export const cachedDeals = cachedPublic("deals", () => activeDeals());
export const cachedFacts = cachedPublic("facts", (a: string, b: string) =>
  productFacts([a, b]),
);
export const cachedAlternatives = cachedPublic("alternatives", (id: string) =>
  alternativesFor(id),
);
export const cachedPosts = cachedPublic("posts", (page: number) =>
  listPosts(page),
);
export const cachedPost = cachedPublic("post", (slug: string) =>
  postBySlug(slug),
);
export const cachedMorePosts = cachedPublic("more-posts", (id: string) =>
  morePosts(id),
);

/** A maker's profile and follower count, as signed-out visitors see it. */
export const cachedMaker = cachedPublic("maker", async (id: string) => {
  const maker = await loadMaker(id);
  return maker && { maker, follow: await followState(id) };
});

/** A live launch's page, as signed-out visitors see it; null if not public. */
export const cachedProductPage = cachedPublic("product", async (id: string) => {
  const page = await readProductPage(id);
  return page?.product.published ? page : null;
});

export const cachedSitemapProducts = cachedPublic(
  "sitemap-products",
  async () => {
    const [products, listings] = await Promise.all([
      db.productLaunch.findMany({
        where: { published: true },
        select: { id: true, userId: true, createdAt: true, editedAt: true },
        orderBy: { createdAt: "desc" },
        take: 45000,
      }),
      db.catalogListing.findMany({
        where: { kind: "product", sample: false },
        select: { slug: true, category: true },
      }),
    ]);
    return { products, listings };
  },
);
export const cachedSitemapPosts = cachedPublic("sitemap-posts", () =>
  db.blogPost.findMany({
    where: { publishedAt: { not: null, lte: new Date() } },
    select: { slug: true, updatedAt: true },
    orderBy: { publishedAt: "desc" },
    take: 5000,
  }),
);

/** Name, tagline and logo of a live launch, for its images. */
export const cachedProductLogo = cachedPublic("product-logo", (id: string) =>
  db.productLaunch.findFirst({
    where: { id, published: true },
    select: { name: true, tagline: true, logo: true },
  }),
);

/**
 * Ads paid for now. The caller drops those whose time has run out since.
 * A paid, renewed, ended or edited ad drops this (refreshActiveAds).
 */
export const cachedAds = cachedPublic("ads", () =>
  db.adBooking.findMany({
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
      paidUntil: true,
    },
    orderBy: { createdAt: "asc" },
  }),
);
