import { type MetadataRoute } from "next";
import { siteConfig } from "~/config/site";

const pages = [
  { path: "", priority: 1 },
  { path: "/directories", priority: 0.9 },
  { path: "/pricing", priority: 0.9 },
  { path: "/privacy-policy", priority: 0.3 },
  { path: "/terms-and-conditions", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteConfig.url.replace(/\/$/, "");
  return pages.map((page) => ({ url: `${origin}${page.path}`, changeFrequency: "monthly" as const, priority: page.priority }));
}
