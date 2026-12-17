import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RiArrowRightLine } from "react-icons/ri";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { SerpPreview } from "~/components/tools/SerpPreview";
import { UrlChecker } from "~/components/tools/UrlChecker";
import { UtmBuilder } from "~/components/tools/UtmBuilder";
import { SEO_TOOLS, seoTool } from "~/config/seo-tools";
import "~/styles/launches.css";
import "~/styles/product-page.css";
import "~/styles/tools.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return SEO_TOOLS.map((tool) => ({ tool: tool.slug }));
}

type Params = { params: Promise<{ tool: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const tool = seoTool((await params).tool);
  if (!tool) return {};
  const url = `/tools/${tool.slug}`;
  return {
    title: tool.title,
    description: tool.description,
    alternates: { canonical: url },
    openGraph: { url, title: tool.title, description: tool.description },
  };
}

function ToolApp({ slug }: { slug: string }) {
  switch (slug) {
    case "meta-tag-checker":
      return <UrlChecker mode="meta" />;
    case "open-graph-checker":
      return <UrlChecker mode="og" />;
    case "robots-txt-checker":
      return <UrlChecker mode="robots" />;
    case "serp-preview":
      return <SerpPreview />;
    case "utm-builder":
      return <UtmBuilder />;
    default:
      return null;
  }
}

export default async function ToolPage({ params }: Params) {
  const tool = seoTool((await params).tool);
  if (!tool) notFound();
  const others = SEO_TOOLS.filter((item) => item.slug !== tool.slug);
  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: tool.name,
      description: tool.description,
      applicationCategory: "SEOApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: tool.faq.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];

  return (
    <LaunchShell className="product-page">
      <article className="product list-page tools-page">
        <nav className="list-crumbs" aria-label="Breadcrumb">
          <Link href="/tools">Free SEO tools</Link> / {tool.name}
        </nav>
        <header className="list-head">
          <h1>{tool.name}</h1>
          <p>{tool.intro}</p>
        </header>

        <ToolApp slug={tool.slug} />

        <section className="tool-faq">
          <h2>Questions</h2>
          {tool.faq.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>

        <aside className="tool-cta">
          <div>
            <strong>Tags fixed? Launch it.</strong>
            <p>
              Launch free on GetLaunched and earn a dofollow backlink, or let us
              submit your product to 100+ directories for you.
            </p>
          </div>
          <div className="tool-cta-links">
            <Link href="/dashboard/product/new">Launch your product</Link>
            <Link href="/directories">
              Submit to directories <RiArrowRightLine aria-hidden="true" />
            </Link>
          </div>
        </aside>

        <nav className="tool-others" aria-label="More free tools">
          <h2>More free tools</h2>
          <ul>
            {others.map((item) => (
              <li key={item.slug}>
                <Link href={`/tools/${item.slug}`}>
                  <strong>{item.name}</strong>
                  <span>{item.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </article>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structured).replace(/</g, "\\u003c"),
        }}
      />
    </LaunchShell>
  );
}
