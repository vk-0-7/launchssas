import type { Metadata } from "next";
import Link from "next/link";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { siteConfig } from "~/config/site";
import { SITE_FAQ } from "~/config/site-faq";
import "~/styles/launches.css";
import "~/styles/product-page.css";
import "~/styles/info-pages.css";

export const metadata: Metadata = {
  title: "FAQ: launching, ranking and directory submissions",
  description:
    "Answers about launching on GetLaunched: free and Premium launches, launch weeks, ranking, dofollow backlinks, directory submissions and payments.",
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  const structured = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: SITE_FAQ.flatMap((section) =>
      section.items.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    ),
  };
  return (
    <LaunchShell className="product-page">
      <article className="product list-page info-page">
        <header className="list-head">
          <h1>Frequently asked questions</h1>
          <p>
            Everything about launching on {siteConfig.name}. See also the{" "}
            <Link href="/pricing#faq">pricing FAQ</Link> and the{" "}
            <Link href="/directories#faq">directory FAQ</Link>.
          </p>
        </header>
        <nav className="info-jump" aria-label="Sections">
          {SITE_FAQ.map((section) => (
            <a key={section.id} href={`#${section.id}`}>
              {section.title}
            </a>
          ))}
        </nav>
        {SITE_FAQ.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="info-faq"
            aria-labelledby={`${section.id}-title`}
          >
            <h2 id={`${section.id}-title`}>{section.title}</h2>
            {section.items.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </section>
        ))}
        {siteConfig.email ? (
          <p className="info-note">
            Something else? Email us at{" "}
            <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>.
          </p>
        ) : null}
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
