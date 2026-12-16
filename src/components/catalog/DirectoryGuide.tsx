import type { CatalogListing } from "@prisma/client";
import { useState } from "react";
import Link from "next/link";
import {
  RiArrowRightLine,
  RiCheckLine,
  RiFileList3Line,
  RiGlobalLine,
  RiMailLine,
  RiSearchEyeLine,
} from "react-icons/ri";
import { pricingPlans } from "~/config/pricing";
import { ListingIcon } from "./CatalogFrame";

const stages = [
  [
    "Share your URL",
    "Enter your public homepage and confirm your product name and contact email.",
    RiGlobalLine,
  ],
  [
    "Choose a directory",
    "Compare the audience, submission cost and link type. Use Submit on a catalog row to request a specific directory.",
    RiSearchEyeLine,
  ],
  [
    "Request a review",
    "Send your details to ListMySaaS. Each request is saved for review before any directory receives it.",
    RiMailLine,
  ],
] as const;

export function ExampleReport({ listings }: { listings: CatalogListing[] }) {
  const [liveOnly, setLiveOnly] = useState(false);
  // One listing per category, so the example shows a realistic mix.
  const rows = listings
    .filter(
      (item, index) =>
        listings.findIndex(({ category }) => category === item.category) ===
        index,
    )
    .slice(0, 5);
  const live = rows.slice(0, 3);
  return (
    <section id="report" className="report-panel">
      <div className="report-top">
        <RiFileList3Line /> Example report <span>orbital.example</span>
      </div>
      <div className="report-summary">
        <strong>
          {live.length} of {rows.length} live
        </strong>
        <button aria-pressed={liveOnly} onClick={() => setLiveOnly(!liveOnly)}>
          {liveOnly ? "Show all" : "Live only"}
        </button>
      </div>
      <progress
        value={live.length}
        max={rows.length || 1}
        aria-label="Example live listings"
      />
      <ul>
        {(liveOnly ? live : rows).map((item, index) => (
          <li key={item.slug}>
            <ListingIcon listing={item} />
            <strong>{item.name}</strong>
            <span>{item.category}</span>
            <b data-live={index < 3}>
              {index < 3 ? (
                <>
                  <RiCheckLine /> Live
                </>
              ) : index === 3 ? (
                "In review"
              ) : (
                "Queued"
              )}
            </b>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DirectoryGuide() {
  return (
    <>
      <section id="how" className="guide-block">
        <h2>How submissions work</h2>
        <ol className="guide-steps">
          {stages.map(([title, details, Icon]) => (
            <li key={title}>
              <span className="guide-icon">
                <Icon aria-hidden="true" />
              </span>
              <h3>{title}</h3>
              <p>{details}</p>
            </li>
          ))}
        </ol>
      </section>
      <section id="plans" className="guide-block">
        <div className="directory-heading">
          <h2>Directory submission plans</h2>
          <Link className="guide-link" href="/pricing">
            Compare plans and yearly pricing
            <RiArrowRightLine aria-hidden="true" />
          </Link>
        </div>
        <div className="directory-plans">
          {pricingPlans.map((plan) => (
            <div key={plan.slug} data-popular={plan.popular}>
              <h3>
                {plan.name}
                {plan.popular && <span>Most popular</span>}
              </h3>
              <p>{plan.description}</p>
              <p className="directory-price">
                <strong>${plan.monthlyPrice}</strong> / month
              </p>
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <RiCheckLine aria-hidden="true" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link href="/pricing">Choose {plan.name}</Link>
            </div>
          ))}
        </div>
      </section>
      <section id="faq" className="guide-block guide-faq">
        <h2>Frequently asked questions</h2>
        <div>
          {[
            [
              "Can I choose where my product appears?",
              "Yes. Filter the catalog and choose Submit beside a directory to request a listing there. Each directory decides which products it publishes.",
            ],
            [
              "What does dofollow mean?",
              "A dofollow link is a standard link that search engines can follow. Conditional means the directory follows your link only if you pay, show its badge, verify your product or rank near the top. Directory policies can change, so check the published listing.",
            ],
            [
              "Does sending a request publish my product?",
              "The form saves your request for review. The example report illustrates possible listing statuses.",
            ],
            [
              "Will a directory listing improve my ranking?",
              "A listing gives people another way to discover your product. Search engines decide how a page ranks.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
