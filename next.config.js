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
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // No other site may frame these pages (clickjacking on dashboard/admin).
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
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
