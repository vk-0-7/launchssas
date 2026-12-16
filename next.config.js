import "./src/env.js";

function postHogHost() {
  return process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";
}

/** @type {import("next").NextConfig} */
const config = {
  images: {
    // Serve originals; switch on optimization once real product imagery is in place.
    unoptimized: true,
  },
  async rewrites() {
    if (!process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN) return [];
    const host = postHogHost();
    const assets = host.replace(/^(https?:\/\/)([^.]+)\.i\.posthog\.com$/, "$1$2-assets.i.posthog.com");
    return [
      { source: "/ingest/static/:path*", destination: `${assets}/static/:path*` },
      { source: "/ingest/:path*", destination: `${host}/:path*` },
    ];
  },
};

export default config;
