import { categoryFor } from "~/config/categories";
import { defaultCatalog } from "~/config/catalog";
import { db } from "~/server/db";
import { promoteDueLaunches } from "~/server/schedule";

export async function loadCatalog(kind: "product" | "directory") {
  try {
    if (kind === "product") await promoteDueLaunches();
    const listings = await db.catalogListing.findMany({
      where: { kind },
      orderBy: [{ score: "desc" }, { name: "asc" }],
    });
    // An empty kind in a seeded catalog is real (e.g. sample products were
    // removed before the first launch); only an empty catalog uses defaults.
    if (listings.length || (await db.catalogListing.count()))
      // Older launches have free-text categories: show the fixed ones.
      return kind === "product"
        ? listings.map((listing) => ({
            ...listing,
            category: categoryFor(listing.category).name,
          }))
        : listings;
  } catch {
    // Keep the public preview usable before the catalog tables are installed.
  }
  return defaultCatalog.filter((listing) => listing.kind === kind);
}

/**
 * Launches booked for the coming weeks shown on the home board, before
 * `until` (exclusive). They're listed but can't be upvoted yet.
 */
export async function loadUpcoming(until: number) {
  try {
    const listings = await db.catalogListing.findMany({
      where: { kind: "upcoming-product", launchedAt: { lt: new Date(until) } },
      orderBy: [{ featured: "desc" }, { name: "asc" }],
    });
    return listings.map((listing) => ({
      ...listing,
      category: categoryFor(listing.category).name,
    }));
  } catch {
    return [];
  }
}
