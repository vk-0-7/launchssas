const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");

if (process.env.NODE_ENV === "production" && !configuredUrl) {
  throw new Error(
    "NEXT_PUBLIC_APP_URL must be set before deploying GetLaunched.",
  );
}

const siteUrl = configuredUrl ?? "http://localhost:3000";

export const siteConfig = {
  name: "GetLaunched",
  logo: "/launches/mark.svg",
  faviconIco: "/favicon.ico",
  faviconPng: "/favicon.png",
  ogImage: "/opengraph-image.png",
  twitterImage: "/twitter-image.png",
  socialImageWidth: 1200,
  socialImageHeight: 675,
  domain: new URL(siteUrl).host,
  url: siteUrl,
  // TODO: final positioning copy.
  description:
    "Get your SaaS listed on 100 high-quality directories and launch platforms, submitted for you.",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "",
  // Full profile URLs, e.g. "https://x.com/yourhandle". Icons show only when set.
  twitter: "",
  linkedin: "",
};

export const absoluteUrl = (path = "/") =>
  new URL(path, `${siteConfig.url}/`).toString();
