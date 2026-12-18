import type { CatalogListing } from "@prisma/client";
import { useState } from "react";
import {
  RiCheckLine,
  RiFileList3Line,
  RiGlobalLine,
  RiMailLine,
  RiSearchEyeLine,
} from "react-icons/ri";
import {
  DIRECTORY_PLANS,
  DIRECTORY_PLAN_IDS,
  type DirectoryPlan,
} from "~/config/directory-service";
import { ListingIcon } from "./CatalogFrame";
import { DirectoryPromise } from "./DirectoryPromise";

const stages = [
  [
    "Paste your URL",
    "We read your website and fill in your name, tagline, description, logo and screenshot. You check and edit them.",
    RiGlobalLine,
  ],
  [
    "Pay once, we start",
    "We begin with directories that need no account. For the ones that email a sign-up link, connect your email and forward its mail to your private GetLaunched inbox.",
    RiMailLine,
  ],
  [
    "We submit and report",
    "Our agent signs up and submits your product to each directory, confirms the emails, and your dashboard shows where you’re live with links.",
    RiSearchEyeLine,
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

export function DirectoryGuide({
  onStart,
}: {
  onStart: (plan: DirectoryPlan) => void;
}) {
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
          <h2>Choose your directory submission plan</h2>
        </div>
        <div className="directory-plans">
          {DIRECTORY_PLAN_IDS.map((id) => {
            const plan = DIRECTORY_PLANS[id];
            return (
              <div key={id} data-popular={id === "growth"}>
                <h3>
                  {plan.name}{" "}
                  <span>{id === "growth" ? "Best value" : "One-time"}</span>
                </h3>
                <p>
                  Submit your product to {plan.directoryCount} startup, SaaS and
                  AI directories.
                </p>
                <p className="directory-price">
                  <strong>${plan.price}</strong> once
                </p>
                <ul>
                  {[
                    `${plan.directoryCount} directories, the free listing on each`,
                    "AI-filled listing details you can edit",
                    "Sign-ups, email confirmations and forms done for you",
                    "Live status and listing links on your dashboard",
                    "Links tagged with UTM so you see the traffic",
                  ].map((feature) => (
                    <li key={feature}>
                      <RiCheckLine aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={() => onStart(id)}>
                  Submit to {plan.directoryCount} directories
                </button>
              </div>
            );
          })}
        </div>
      </section>
      <DirectoryPromise onStart={onStart} />
      <section id="faq" className="guide-block guide-faq">
        <h2>Frequently asked questions</h2>
        <div>
          {[
            [
              "Which directories do you submit to?",
              "$49 covers 100 directories and $99 covers 300. We use directories that offer a free listing, skipping paid-only listings and those that require a backlink badge. If a directory can’t list your product, we swap in another one, so you still get the number you paid for.",
            ],
            [
              "Do I need to connect my email?",
              "Not to get started: we submit right away to directories that need no account. Others send sign-up links and codes by email, and those wait until you connect yours. Forward an address on your domain (for example listings@yourdomain.com) to your private GetLaunched inbox, and our agent can confirm them for you. Only mail from the directory being submitted is read, and it’s deleted after 14 days. Some review sites only accept an address on your own domain.",
            ],
            [
              "What does dofollow mean?",
              "A dofollow link is a standard link that search engines can follow. Conditional means the directory follows your link only if you pay, show its badge, verify your product or rank near the top. Directory policies can change, so check the published listing.",
            ],
            [
              "How long does it take?",
              "Most submissions finish within a few days. Each directory then reviews submissions on its own schedule, so some listings go live weeks later. Your dashboard updates as they do.",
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
