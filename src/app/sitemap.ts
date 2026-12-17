import { type MetadataRoute } from "next";
import { CATEGORIES } from "~/config/categories";
import { directoryCatalog } from "~/config/directories";
import { availableLists } from "~/config/directory-lists";
import { siteConfig } from "~/config/site";
import { db } from "~/server/db";

export const revalidate = 3600;

const pages = [
  { path: "", priority: 1 },
  { path: "/directories", priority: 0.9 },
  ...availableLists(directoryCatalog).map((list) => ({
    path: `/directories/${list.slug}`,
    priority: 0.7,
  })),
  { path: "/categories", priority: 0.8 },
  { path: "/top", priority: 0.7 },
  { path: "/deals", priority: 0.6 },
  { path: "/upcoming", priority: 0.6 },
  { path: "/winners", priority: 0.7 },
  ...CATEGORIES.map((category) => ({
    path: `/categories/${category.slug}`,
    priority: 0.6,
  })),
  { path: "/pricing", priority: 0.9 },
  { path: "/privacy-policy", priority: 0.3 },
  { path: "/terms-and-conditions", priority: 0.3 },
];

async function productPages(origin: string): Promise<MetadataRoute.Sitemap> {
  try {
    const products = await db.productLaunch.findMany({
      where: { published: true },
      select: { id: true, userId: true, createdAt: true, editedAt: true },
      orderBy: { createdAt: "desc" },
      take: 45000,
    });
    const makers = [...new Set(products.map((product) => product.userId))];
    return [
      ...products.map((product) => ({
        url: `${origin}/products/${product.id}`,
        lastModified: product.editedAt ?? product.createdAt,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...makers.map((id) => ({
        url: `${origin}/makers/${id}`,
        changeFrequency: "weekly" as const,
        priority: 0.4,
      })),
    ];
  } catch {
    // Keep the static pages if the database is unavailable.
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteConfig.url.replace(/\/$/, "");
  return [
    ...pages.map((page) => ({
      url: `${origin}${page.path}`,
      changeFrequency: "monthly" as const,
      priority: page.priority,
    })),
    ...(await productPages(origin)),
  ];
}
