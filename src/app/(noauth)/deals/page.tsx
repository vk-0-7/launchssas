import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { LaunchFooter } from "~/components/catalog/LaunchFooter";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { DealOffer } from "~/components/catalog/ProductDeal";
import { categoryFor } from "~/config/categories";
import { readDetails } from "~/lib/launch";
import { activeDeals } from "~/server/deals";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "SaaS Deals and Discounts from New Launches",
  description:
    "Launch discounts, coupon codes and extended trials from products launching on GetLaunched.",
  alternates: { canonical: "/deals" },
};

export default async function DealsPage() {
  const deals = await activeDeals().catch(() => []);
  return (
    <LaunchShell className="product-page">
      <article className="product list-page">
        <header className="list-head">
          <h1>Launch deals</h1>
          <p>
            Discounts and extended trials from makers launching on GetLaunched.
            Launched a product? Add a deal from your product page.
          </p>
        </header>
        {deals.length ? (
          <ul className="deal-list">
            {deals.map(({ product, ...deal }) => {
              const category = readDetails(product.details).category;
              return (
                <li key={product.id}>
                  <Link href={`/products/${product.id}`}>
                    <Image
                      unoptimized
                      src={product.logo}
                      width={48}
                      height={48}
                      alt=""
                    />
                    <span>
                      <strong>{product.name}</strong>
                      <small>{product.tagline}</small>
                      {category && <small>{categoryFor(category).name}</small>}
                    </span>
                  </Link>
                  <DealOffer
                    compact
                    fallbackUrl={product.website}
                    deal={{
                      ...deal,
                      endsAt: deal.endsAt?.toISOString() ?? null,
                    }}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="launch-list-empty">
            No deals running right now. Check back after the next launch day.
          </p>
        )}
      </article>
      <LaunchFooter />
    </LaunchShell>
  );
}
