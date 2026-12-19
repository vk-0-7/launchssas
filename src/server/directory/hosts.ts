/** Hosts a directory's emails may send the agent to. */
export function sameSite(host: string, domain: string) {
  const h = host.toLowerCase().replace(/^www\./, "");
  const d = domain.toLowerCase().replace(/^www\./, "");
  return h === d || h.endsWith("." + d) || d.endsWith("." + h);
}

/** Auth providers that send magic links on a directory's behalf. */
export const AUTH_HOSTS =
  /(^|\.)(supabase\.co|clerk\.accounts\.dev|clerk\.com|auth0\.com|firebaseapp\.com|stytch\.com|magic\.link|workos\.com|kinde\.com|descope\.com)$/i;

/**
 * Form builders a directory may host its submit form on (Typeform, Tally…).
 * The agent can fill these when the directory links to them, but never types
 * the account password there.
 */
export function formHost(url: string) {
  if (!URL.canParse(url)) return false;
  const { hostname, pathname, protocol } = new URL(url);
  if (protocol !== "https:") return false;
  const host = hostname.toLowerCase();
  if (host === "docs.google.com") return pathname.startsWith("/forms/");
  return /(^|\.)(typeform\.com|tally\.so|forms\.gle|airtable\.com|jotform\.com|fillout\.com|forms\.office\.com|forms\.microsoft\.com|paperform\.co|formstack\.com|cognitoforms\.com|getform\.io|formspree\.io|heyflow\.app|youform\.com|forms\.app)$/.test(
    host,
  );
}
