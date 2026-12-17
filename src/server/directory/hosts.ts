/** Hosts a directory's emails may send the agent to. */
export function sameSite(host: string, domain: string) {
  const h = host.toLowerCase().replace(/^www\./, "");
  const d = domain.toLowerCase().replace(/^www\./, "");
  return h === d || h.endsWith("." + d) || d.endsWith("." + h);
}

/** Auth providers that send magic links on a directory's behalf. */
export const AUTH_HOSTS =
  /(^|\.)(supabase\.co|clerk\.accounts\.dev|clerk\.com|auth0\.com|firebaseapp\.com|stytch\.com|magic\.link|workos\.com|kinde\.com|descope\.com)$/i;
