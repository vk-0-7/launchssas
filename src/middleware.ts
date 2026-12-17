import { NextResponse, type NextRequest } from "next/server";
import { classifyAcquisitionSource } from "~/lib/attribution";

const TRACKING_PARAMS = new Set(["fbclid", "gclid", "msclkid", "ref", "source", "utm_campaign", "utm_content", "utm_medium", "utm_source", "utm_term"]);
const INTERNAL_PREFIXES = ["/api", "/admin", "/dashboard", "/sign-in", "/sign-up"];
const FIRST_TOUCH_COOKIE = "lms_first_touch";
const CASE_SENSITIVE_IDS = new Set(["makers"]);

/** Host from NEXT_PUBLIC_APP_URL (e.g. www.getlaunched.online); apex/www twins redirect to it. */
function canonicalHostname() {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (!configured) return null;
  const { hostname } = new URL(configured);
  return hostname === "localhost" ? null : hostname;
}

const bareHost = (hostname: string) => hostname.replace(/^www\./, "");

export function firstTouchFromRequest(request: NextRequest) {
  const url = new URL(request.url);
  const source = url.searchParams.get("utm_source");
  const referrer = request.headers.get("referer") ?? "";
  return {
    landing_page: url.pathname,
    landing_cluster: url.pathname.split("/").find(Boolean) ?? "home",
    referrer,
    source: classifyAcquisitionSource(source, referrer),
    captured_at: new Date().toISOString(),
  };
}

export function middleware(request: NextRequest) {
  const url = new URL(request.url);
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const canonicalHost = canonicalHostname();
  const productionHost = Boolean(canonicalHost) && bareHost(url.hostname) === bareHost(canonicalHost!);
  let changed = false;
  if (productionHost && url.hostname !== canonicalHost) { url.hostname = canonicalHost!; changed = true; }
  if (productionHost && (url.protocol !== "https:" || forwardedProto === "http")) { url.protocol = "https:"; changed = true; }
  // Lowercase paths for canonical URLs, except case-sensitive IDs (maker
  // profiles use auth user IDs, which mix upper and lower case).
  const [, first = "", ...rest] = url.pathname.split("/");
  const lowercase = CASE_SENSITIVE_IDS.has(first.toLowerCase()) ? ["", first.toLowerCase(), ...rest].join("/") : url.pathname.toLowerCase();
  if (url.pathname !== lowercase) { url.pathname = lowercase; changed = true; }
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) { url.pathname = url.pathname.replace(/\/+$/, ""); changed = true; }
  if (!INTERNAL_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) for (const key of [...url.searchParams.keys()]) if (TRACKING_PARAMS.has(key.toLowerCase())) { url.searchParams.delete(key); changed = true; }
  if (!changed) return NextResponse.next();
  const response = NextResponse.redirect(url, 308);
  // Capture attribution on the original request, before canonicalization removes
  // tracking parameters. Never replace an earlier first touch.
  if (!request.cookies.has(FIRST_TOUCH_COOKIE)) {
    response.cookies.set(FIRST_TOUCH_COOKIE, encodeURIComponent(JSON.stringify(firstTouchFromRequest(request))), {
      maxAge: 60 * 60 * 24 * 30,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }
  return response;
}

export const config = {
  matcher: [
    // Never execute middleware for high-frequency authenticated/API traffic,
    // analytics ingestion, generated media, framework assets, or crawl feeds.
    "/((?!api(?:/|$)|dashboard(?:/|$)|ingest(?:/|$)|_next(?:/|$)|sign-in(?:/|$)|sign-up(?:/|$)|robots\\.txt$|sitemap(?:-index)?\\.xml$|favicon\\.ico$|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|woff2)$).*)",
  ],
};
