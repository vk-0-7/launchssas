const LOCAL_ORIGIN = "http://localhost:3000";

/** The auth base URL is the configured app URL (required in production). */
export function authBaseURL(nodeEnv: string | undefined, configuredUrl: string | undefined) {
  const url = configuredUrl?.replace(/\/$/, "");
  if (nodeEnv === "production" && !url) throw new Error("NEXT_PUBLIC_APP_URL is required in production.");
  return url ?? LOCAL_ORIGIN;
}

/** Trust the configured origin plus its www/apex twin, and localhost outside production. */
export function trustedOrigins(nodeEnv: string | undefined, configuredUrl: string | undefined) {
  const origins = new Set<string>();
  if (configuredUrl) {
    const url = new URL(configuredUrl);
    origins.add(url.origin);
    const twin = url.hostname.startsWith("www.") ? url.hostname.slice(4) : `www.${url.hostname}`;
    origins.add(`${url.protocol}//${twin}${url.port ? `:${url.port}` : ""}`);
  }
  if (nodeEnv !== "production") origins.add(LOCAL_ORIGIN);
  return [...origins];
}

/** How a new session was made, from the auth endpoint that made it. */
export function signInMethod(path: string | undefined) {
  if (path === "/magic-link/verify") return "email";
  if (path === "/callback/:id" || path === "/sign-in/social") return "google";
  return "other";
}
