import type { Metadata } from "next";
import Link from "next/link";
import { RiArrowRightLine } from "react-icons/ri";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { SEO_TOOLS } from "~/config/seo-tools";
import "~/styles/launches.css";
import "~/styles/product-page.css";
import "~/styles/tools.css";

export const metadata: Metadata = {
  title: "Free SEO tools for SaaS launches",
  description:
    "Free tools to get your SaaS ready for launch: meta tag checker, Open Graph preview, robots.txt and sitemap checker, Google SERP preview and UTM link builder.",
  alternates: { canonical: "/tools" },
};

export default function ToolsPage() {
  return (
    <LaunchShell className="product-page">
      <article className="product list-page tools-page">
        <header className="list-head">
          <h1>Free SEO tools</h1>
          <p>
            Check your site before launch day. No sign-up, no limits worth
            noticing.
          </p>
        </header>
        <ul className="tool-cards">
          {SEO_TOOLS.map((tool) => (
            <li key={tool.slug}>
              <Link href={`/tools/${tool.slug}`}>
                <strong>{tool.name}</strong>
                <span>{tool.summary}</span>
                <em>
                  Open tool <RiArrowRightLine aria-hidden="true" />
                </em>
              </Link>
            </li>
          ))}
        </ul>
      </article>
    </LaunchShell>
  );
}
