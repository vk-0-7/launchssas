import type { Metadata } from "next";
import Link from "next/link";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { CATEGORIES } from "~/config/categories";
import { cachedCategoryCounts } from "~/server/catalog-cache";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "SaaS Product Categories",
  description:
    "Browse SaaS and startup products launched on GetLaunched by category: AI, developer tools, marketing, productivity and more.",
  alternates: { canonical: "/categories" },
};

export default async function CategoriesPage() {
  const counts = await cachedCategoryCounts().catch(() => new Map<string, number>());
  return (
    <LaunchShell className="product-page">
      <article className="product list-page">
        <header className="list-head">
          <h1>Categories</h1>
          <p>Every product launched on GetLaunched, grouped by what it does.</p>
        </header>
        <ul className="category-grid">
          {CATEGORIES.map((category) => (
            <li key={category.slug}>
              <Link href={`/categories/${category.slug}`}>
                <strong>{category.name}</strong>
                <small>{category.description}</small>
                <span>
                  {counts.get(category.slug) ?? 0}{" "}
                  {counts.get(category.slug) === 1 ? "product" : "products"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </article>
    </LaunchShell>
  );
}
