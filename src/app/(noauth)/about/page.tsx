import type { Metadata } from "next";
import Link from "next/link";
import { RiArrowRightLine } from "react-icons/ri";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { DIRECTORY_PLANS } from "~/config/directory-service";
import { siteConfig } from "~/config/site";
import { FREE_PER_WEEK } from "~/server/schedule";
import "~/styles/launches.css";
import "~/styles/product-page.css";
import "~/styles/blog.css";
import "~/styles/info-pages.css";

export const metadata: Metadata = {
  title: `About ${siteConfig.name}`,
  description: `${siteConfig.name} is a weekly launch board for SaaS products, with a done-for-you directory submission service. Here is how it works.`,
  alternates: { canonical: "/about" },
};

const { growth } = DIRECTORY_PLANS;

const steps = [
  [
    "Launch",
    `Add your product with its website, logo, screenshots and details. Free launches take one of ${FREE_PER_WEEK} free spots each week; paid launches pick their week.`,
  ],
  [
    "Get feedback",
    "For a week, people upvote, comment and review. You reply as the maker, and add co-makers so your team can too.",
  ],
  [
    "Keep the momentum",
    "The week’s top three join the Hall of Fame. Your product page stays up with its upvotes, reviews and a backlink to your site.",
  ],
] as const;

export default function AboutPage() {
  return (
    <LaunchShell className="product-page">
      <article className="product list-page info-page">
        <header className="list-head">
          <h1>About {siteConfig.name}</h1>
          <p>
            A weekly launch board for SaaS products, built for makers who want
            their first users and a place on the web that links back to them.
          </p>
        </header>

        <section className="info-block">
          <h2>Why it exists</h2>
          <p>
            Launching a SaaS usually means posting in a dozen places and hoping
            something sticks. {siteConfig.name} gives every launch a week on a
            board people actually browse, a product page that search engines and
            AI assistants can find, and a simple way to get listed on the
            directories founders are told to submit to.
          </p>
        </section>

        <section className="info-block">
          <h2>How a launch works</h2>
          <ol className="info-steps">
            {steps.map(([title, text], i) => (
              <li key={title}>
                <b>{i + 1}</b>
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="info-block">
          <h2>What we offer</h2>
          <ul className="info-offers">
            <li>
              <Link href="/">
                <strong>The launch board</strong>
                <span>
                  This week’s launches, ranked by upvotes. Free to launch.
                </span>
              </Link>
            </li>
            <li>
              <Link href="/directories">
                <strong>Directory submissions</strong>
                <span>
                  We submit your product to up to {growth.directoryCount}{" "}
                  startup and SaaS directories, for a one-time price.
                </span>
              </Link>
            </li>
            <li>
              <Link href="/tools">
                <strong>Free SEO tools</strong>
                <span>Check your tags and share previews before launch.</span>
              </Link>
            </li>
            <li>
              <Link href="/blog">
                <strong>The blog</strong>
                <span>Launch stories and practical launch guides.</span>
              </Link>
            </li>
          </ul>
        </section>

        <section className="info-block">
          <h2>How we keep it fair</h2>
          <ul className="info-list">
            <li>
              Each website has one live launch, and only its makers can relaunch
              it, so nobody can launch someone else’s product.
            </li>
            <li>Only signed-in people can upvote, once per product.</li>
            <li>
              Anyone can report a launch or comment, and reports are reviewed by
              a person.
            </li>
            <li>
              Paid launches are labelled, and their place above free launches is
              the only ranking advantage they buy.
            </li>
          </ul>
        </section>

        <aside className="blog-cta info-cta">
          <div>
            <strong>Ready to launch?</strong>
            <p>
              Questions first? Read the <Link href="/faq">FAQ</Link>
              {siteConfig.email ? (
                <>
                  {" "}
                  or email{" "}
                  <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>
                </>
              ) : null}
              .
            </p>
          </div>
          <Link href="/dashboard/product/new">
            Launch your product <RiArrowRightLine aria-hidden="true" />
          </Link>
        </aside>
      </article>
    </LaunchShell>
  );
}
