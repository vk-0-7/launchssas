import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { loadCatalog, loadUpcoming } from "~/server/catalog";

/**
 * The home page is rendered per request (it reads ?view/?week/?q), so it used
 * to query the catalog for every visitor and crawler, which kept Neon awake.
 * Its two catalog reads are now cached for everyone and dropped whenever a
 * listing changes (publish, upvote, comment, edit, admin, account deletion).
 */
export const CATALOG_TAG = "catalog";
const CATALOG_TTL_SECONDS = 600;

type CachedRow = Record<string, unknown>;

/** unstable_cache stores JSON, so put the listing dates back as Dates. */
function reviveDates<T>(rows: T[]): T[] {
  return rows.map((row) => {
    const copy = { ...(row as CachedRow) };
    for (const key of ["launchedAt", "createdAt", "updatedAt"])
      if (typeof copy[key] === "string") copy[key] = new Date(copy[key]);
    return copy as T;
  });
}

const cachedProducts = unstable_cache(
  () => loadCatalog("product"),
  ["catalog-products"],
  { revalidate: CATALOG_TTL_SECONDS, tags: [CATALOG_TAG] },
);

const cachedUpcoming = unstable_cache(
  (until: number) => loadUpcoming(until),
  ["catalog-upcoming"],
  { revalidate: CATALOG_TTL_SECONDS, tags: [CATALOG_TAG] },
);

export async function loadCachedProducts() {
  return reviveDates(await cachedProducts());
}

export async function loadCachedUpcoming(until: number) {
  return reviveDates(await cachedUpcoming(until));
}

/**
 * Drops the cached catalog and the upcoming page after a listing changes, so
 * changes show at once. Outside a request (tests, scripts, the worker) there
 * is no cache to drop.
 */
export function refreshCatalog() {
  try {
    revalidateTag(CATALOG_TAG);
    revalidatePath("/upcoming");
  } catch {
    // Not in a Next.js request.
  }
}
