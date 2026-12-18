import { track } from "@vercel/analytics";

/**
 * Product events for Vercel Web Analytics, from the browser. Keep names
 * stable (they're how the dashboard groups events) and properties
 * low-cardinality: a plan or slot, never an id or email.
 */
export type AnalyticsEvent =
  | "Upvote"
  | "Launch submitted"
  | "Relaunch submitted"
  | "Directory checkout started"
  | "Ad checkout started";

export function trackEvent(
  name: AnalyticsEvent,
  properties?: Record<string, string | number | boolean>,
) {
  try {
    track(name, properties);
  } catch {
    // Analytics must never break the page.
  }
}

/** Paths whose page views aren't sent at all. */
const PRIVATE_PATHS = /^\/(admin|api)(\/|$)/;
/** Paths whose query string holds a secret, e.g. a signed unsubscribe link. */
const SECRET_QUERY_PATHS = /^\/(unsubscribe|sign-in|sign-up)(\/|$)/;
const SECRET_PARAMS = ["token", "code", "s", "t", "u"];

/** Drops admin page views and strips secrets from URLs before they leave. */
export function scrubAnalyticsUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (PRIVATE_PATHS.test(url.pathname)) return null;
  if (SECRET_QUERY_PATHS.test(url.pathname)) url.search = "";
  for (const key of SECRET_PARAMS) url.searchParams.delete(key);
  return url.toString();
}
