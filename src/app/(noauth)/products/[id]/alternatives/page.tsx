import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RiArrowRightLine } from "react-icons/ri";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { platformsText, pricingText, ratingText } from "~/lib/compare-format";
import {
  comparePath,
  MIN_ALTERNATIVES,
} from "~/server/compare";
import { cachedAlternatives } from "~/server/catalog-cache";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const revalidate = 3600;

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const found = await cachedAlternatives((await params).id).catch(() => null);
  if (!found) return { robots: { index: false, follow: false } };
  const { product, alternatives } = found;
  const names = alternatives
    .slice(0, 3)
    .map((item) => item.name)
    .join(", ");
  return {
    title: `${product.name} alternatives: ${alternatives.length} ${product.category.name} tools compared`,
    description: `Looking for an alternative to ${product.name}? Compare ${names || "similar products"} and other ${product.category.name.toLowerCase()} products by pricing, platforms, upvotes and reviews.`,
    alternates: { canonical: `/products/${product.id}/alternatives` },
    // Too few alternatives makes a thin page.
    robots:
      alternatives.length >= MIN_ALTERNATIVES
        ? undefined
        : { index: false, follow: true },
  };
}

export default async function AlternativesPage({ params }: Params) {
  const found = await cachedAlternatives((await params).id).catch(() => null);
  if (!found) notFound();
  const { product, alternatives } = found;

  return (
    <LaunchShell className="product-page">
      <article className="product list-page">
        <nav className="list-crumbs" aria-label="Breadcrumb">
          <Link href={`/categories/${product.category.slug}`}>
            {product.category.name}
          </Link>{" "}
          / <Link href={`/products/${product.id}`}>{product.name}</Link> /
          Alternatives
        </nav>
        <header className="list-head">
          <h1>{product.name} alternatives</h1>
          <p>
            {alternatives.length
              ? `${alternatives.length} other ${product.category.name.toLowerCase()} product${alternatives.length === 1 ? "" : "s"} launched on GetLaunched, ranked by upvotes. Compare any of them with ${product.name} side by side.`
              : `No other ${product.category.name.toLowerCase()} products have launched yet.`}
          </p>
        </header>

        <section className="alt-current" aria-label={product.name}>
          <Image src={product.logo} alt="" width={48} height={48} unoptimized />
          <div>
            <strong>
              <Link href={`/products/${product.id}`}>{product.name}</Link>
            </strong>
            <small>{product.tagline}</small>
          </div>
          <dl>
            <div>
              <dt>Pricing</dt>
              <dd>{pricingText(product)}</dd>
            </div>
            <div>
              <dt>Upvotes</dt>
              <dd>{product.score.toLocaleString("en-US")}</dd>
            </div>
          </dl>
        </section>

        {alternatives.length > 0 && (
          <ol className="alt-list">
            {alternatives.map((item, i) => (
              <li key={item.id}>
                <span className="launch-rank">{i + 1}</span>
                <Image
                  src={item.logo}
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                />
                <div className="alt-main">
                  <h2>
                    <Link href={`/products/${item.id}`}>{item.name}</Link>
                  </h2>
                  <p>{item.tagline}</p>
                  <dl>
                    <div>
                      <dt>Pricing</dt>
                      <dd>{pricingText(item)}</dd>
                    </div>
                    <div>
                      <dt>Platforms</dt>
                      <dd>{platformsText(item)}</dd>
                    </div>
                    <div>
                      <dt>Reviews</dt>
                      <dd>{ratingText(item)}</dd>
                    </div>
                    <div>
                      <dt>Upvotes</dt>
                      <dd>{item.score.toLocaleString("en-US")}</dd>
                    </div>
                  </dl>
                </div>
                <Link
                  className="alt-compare"
                  href={comparePath(product.id, item.id)}
                >
                  {product.name} vs {item.name}{" "}
                  <RiArrowRightLine aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
        )}
        <p className="alt-more">
          <Link href={`/categories/${product.category.slug}`}>
            All {product.category.name.toLowerCase()} products
          </Link>
        </p>
      </article>
    </LaunchShell>
  );
}
