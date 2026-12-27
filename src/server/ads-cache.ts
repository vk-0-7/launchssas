import { refreshCatalog } from "~/server/catalog-refresh";

/**
 * Drops the cached list of running ads, so a paid, renewed, ended or edited
 * ad shows at once instead of when the cache runs out.
 */
export function refreshActiveAds() {
  refreshCatalog();
}
