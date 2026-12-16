import { defaultCatalog } from "~/config/catalog";
import { db } from "~/server/db";

export async function loadCatalog(kind: "product" | "directory") {
  try {
    const listings = await db.catalogListing.findMany({
      where: { kind },
      orderBy: [{ score: "desc" }, { name: "asc" }],
    });
    // An empty kind in a seeded catalog is real (e.g. sample products were
    // removed before the first launch); only an empty catalog uses defaults.
    if (listings.length || (await db.catalogListing.count())) return listings;
  } catch {
    // Keep the public preview usable before the catalog tables are installed.
  }
  return defaultCatalog.filter((listing) => listing.kind === kind);
}
