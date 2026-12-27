import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import {
  launchedText,
  platformsText,
  pricingText,
  ratingText,
} from "~/lib/compare-format";
import { cachedFacts } from "~/server/catalog-cache";
import { comparePath, type ProductFacts } from "~/server/compare";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const revalidate = 3600;

type Params = { params: Promise<{ a: string; b: string }> };

async function load(params: Params["params"]) {
  const { a, b } = await params;
  if (a === b) return null;
  const facts = await cachedFacts(a, b).catch(() => []);
  return facts.length === 2 ? (facts as [ProductFacts, ProductFacts]) : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const pair = await load(params);
  if (!pair) return { robots: { index: false, follow: false } };
  const [a, b] = pair;
  return {
    title: `${a.name} vs ${b.name}: pricing, platforms and reviews`,
    description: `Compare ${a.name} and ${b.name} side by side: what each does, pricing, platforms, upvotes and reviews from the GetLaunched community.`,
    alternates: { canonical: comparePath(a.id, b.id) },
  };
}

const ROWS: [label: string, value: (product: ProductFacts) => string][] = [
  ["What it does", (p) => p.tagline],
  ["Category", (p) => p.category.name],
  ["Pricing", pricingText],
  ["Platforms", platformsText],
  ["Built for", (p) => p.audience || "Not listed"],
  ["Upvotes", (p) => p.score.toLocaleString("en-US")],
  ["Reviews", ratingText],
  ["Comments", (p) => p.comments.toLocaleString("en-US")],
  ["Launched", launchedText],
];

export default async function ComparePage({ params }: Params) {
  const { a, b } = await params;
  const pair = await load(params);
  if (!pair) notFound();
  // One URL per pair, whichever order people link to.
  const canonical = comparePath(a, b);
  if (canonical !== `/compare/${a}/${b}`) permanentRedirect(canonical);

  return (
    <LaunchShell className="product-page">
      <article className="product list-page">
        <nav className="list-crumbs" aria-label="Breadcrumb">
          <Link href={`/products/${pair[0].id}/alternatives`}>
            {pair[0].name} alternatives
          </Link>{" "}
          / Compare
        </nav>
        <header className="list-head">
          <h1>
            {pair[0].name} vs {pair[1].name}
          </h1>
          <p>
            Both launched on GetLaunched. Here’s how they compare, from what
            their makers listed and what the community voted.
          </p>
        </header>

        <div className="compare-table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <td />
                {pair.map((product) => (
                  <th key={product.id} scope="col">
                    <Link href={`/products/${product.id}`}>
                      <Image
                        src={product.logo}
                        alt=""
                        width={44}
                        height={44}
                        unoptimized
                      />
                      {product.name}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([label, value]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {pair.map((product) => (
                    <td key={product.id}>{value(product)}</td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row">
                  <span className="sr-only">Links</span>
                </th>
                {pair.map((product) => (
                  <td key={product.id}>
                    <Link
                      className="product-tool-link"
                      href={`/products/${product.id}`}
                    >
                      View {product.name}
                    </Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <p className="alt-more">
          {pair.map((product, i) => (
            <span key={product.id}>
              {i > 0 && " · "}
              <Link href={`/products/${product.id}/alternatives`}>
                More {product.name} alternatives
              </Link>
            </span>
          ))}
        </p>
      </article>
    </LaunchShell>
  );
}
