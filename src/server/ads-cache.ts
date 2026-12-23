import { revalidatePath } from "next/cache";

/** Where the home page reads the running ads (cached, see the route). */
export const ACTIVE_ADS_PATH = "/api/ads/active";

/**
 * Drops the cached list of running ads, so a paid, renewed, ended or edited
 * ad shows at once instead of when the cache runs out. Outside a request
 * (tests, scripts) there is no cache to drop.
 */
export function refreshActiveAds() {
  try {
    revalidatePath(ACTIVE_ADS_PATH);
  } catch {
    // Not in a Next.js request.
  }
}
