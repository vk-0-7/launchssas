import { type MetadataRoute } from "next";
import { siteConfig } from "~/config/site";

export default function robots(): MetadataRoute.Robots {
  const disallow = ["/api/", "/dashboard", "/sign-in", "/sign-up"];
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow },
      { userAgent: "OAI-SearchBot", allow: "/", disallow },
      { userAgent: "Claude-SearchBot", allow: "/", disallow },
      { userAgent: "PerplexityBot", allow: "/", disallow },
    ],
    sitemap: `${siteConfig.url.replace(/\/$/, "")}/sitemap.xml`,
  };
}
