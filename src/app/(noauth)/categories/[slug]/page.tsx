import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LaunchFooter } from "~/components/catalog/LaunchFooter";
import { LaunchList } from "~/components/catalog/LaunchList";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { CATEGORIES, categoryBySlug } from "~/config/categories";
import { categoryRows } from "~/server/listings";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const revalidate = 600;

export function generateStaticParams() {
  return CATEGORIES.map((category) => ({ slug: category.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const category = categoryBySlug((await params).slug);
  if (!category) return {};
  return {
    title: `Best ${category.name} Tools and SaaS Products`,
    description: `${category.description} Discover ${category.name.toLowerCase()} products launched by indie makers on GetLaunched, ranked by upvotes.`,
    alternates: { canonical: `/categories/${category.slug}` },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const category = categoryBySlug((await params).slug);
  if (!category) notFound();
  const rows = await categoryRows(category.slug).catch(() => []);
  return (
    <LaunchShell className="product-page">
      <article className="product list-page">
        <nav className="list-crumbs" aria-label="Breadcrumb">
          <Link href="/categories">Categories</Link> / {category.name}
        </nav>
        <header className="list-head">
          <h1>{category.name}</h1>
          <p>{category.description}</p>
        </header>
        <LaunchList
          rows={rows}
          empty={`No ${category.name.toLowerCase()} products yet. Be the first to launch one.`}
        />
        <nav className="category-chips" aria-label="Other categories">
          {CATEGORIES.filter((other) => other.slug !== category.slug).map(
            (other) => (
              <Link key={other.slug} href={`/categories/${other.slug}`}>
                {other.name}
              </Link>
            ),
          )}
        </nav>
      </article>
      <LaunchFooter />
    </LaunchShell>
  );
}
