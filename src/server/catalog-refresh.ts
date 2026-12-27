import { revalidatePath, revalidateTag } from "next/cache";

/** Tags every cached public read (see catalog-cache). */
export const CATALOG_TAG = "catalog";

/**
 * Drops the cached public reads after something public changes, so changes
 * show at once. Outside a request (tests, scripts, the worker) there is no
 * cache to drop.
 */
export function refreshCatalog() {
  try {
    revalidateTag(CATALOG_TAG);
    revalidatePath("/upcoming");
  } catch {
    // Not in a Next.js request.
  }
}
