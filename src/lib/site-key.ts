/**
 * The key that decides whether two website URLs are the same product: no
 * scheme, no leading "www.", no query or fragment, no trailing slash, all
 * lowercase. "https://www.Acme.com/?ref=x" and "http://acme.com" share the
 * key "acme.com"; "acme.com/tools" is a different key.
 *
 * The database computes the same value in the generated "siteKey" columns
 * (migration 20261219100000_site_key); keep the two in step.
 */
export function siteKey(website: string) {
  return website
    .replace(/^https?:\/\//i, "")
    .replace(/[?#][\s\S]*$/, "")
    .replace(/\/+$/, "")
    .toLowerCase()
    .replace(/^www\./, "");
}
