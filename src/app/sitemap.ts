import { type MetadataRoute } from "next";
import { CATEGORIES, categoryFor } from "~/config/categories";
import { MIN_ALTERNATIVES } from "~/server/compare";
import { categoryCounts } from "~/server/listings";
import { directoryCatalog } from "~/config/directories";
import { availableLists } from "~/config/directory-lists";
import { SEO_TOOLS } from "~/config/seo-tools";
import { siteConfig } from "~/config/site";
import { db } from "~/server/db";

export const revalidate = 3600;

const pages = [
  { path: "", priority: 1 },
  { path: "/directories", priority: 0.9 },
  { path: "/free-directories", priority: 0.8 },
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
  { path: "/blog", priority: 0.7 },
  { path: "/faq", priority: 0.6 },
  { path: "/about", priority: 0.5 },
  { path: "/changelog", priority: 0.4 },
  { path: "/tools", priority: 0.7 },
  ...SEO_TOOLS.map((tool) => ({ path: `/tools/${tool.slug}`, priority: 0.6 })),
  { path: "/pricing", priority: 0.9 },
  { path: "/privacy-policy", priority: 0.3 },
  { path: "/terms-and-conditions", priority: 0.3 },
  { path: "/refund-policy", priority: 0.3 },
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
    // An alternatives page is worth indexing once its category has enough.
    const counts = await categoryCounts();
    const listings = await db.catalogListing.findMany({
      where: { kind: "product", sample: false },
      select: { slug: true, category: true },
    });
    const withAlternatives = listings.filter(
      (listing) =>
        (counts.get(categoryFor(listing.category).slug) ?? 0) >
        MIN_ALTERNATIVES,
    );
    return [
      ...products.map((product) => ({
        url: `${origin}/products/${product.id}`,
        lastModified: product.editedAt ?? product.createdAt,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...withAlternatives.map((listing) => ({
        url: `${origin}/products/${listing.slug}/alternatives`,
        changeFrequency: "weekly" as const,
        priority: 0.5,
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

async function blogPages(origin: string): Promise<MetadataRoute.Sitemap> {
  try {
    const posts = await db.blogPost.findMany({
      where: { publishedAt: { not: null, lte: new Date() } },
      select: { slug: true, updatedAt: true },
      orderBy: { publishedAt: "desc" },
      take: 5000,
    });
    return posts.map((post) => ({
      url: `${origin}/blog/${post.slug}`,
      lastModified: post.updatedAt,
      changeFrequency: "monthly",
      priority: 0.6,
    }));
  } catch {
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
    ...(await blogPages(origin)),
  ];
}
