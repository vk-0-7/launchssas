import type { CatalogListing } from "@prisma/client";
import type { FormEvent } from "react";
import {
  RiArrowRightLine,
  RiGlobalLine,
  RiLineChartLine,
  RiShieldCheckLine,
  RiTimeLine,
  RiUserAddLine,
  RiVerifiedBadgeLine,
} from "react-icons/ri";
import {
  DIRECTORY_PLANS,
  type DirectoryPlan,
} from "~/config/directory-service";
import { ListingIcon } from "./CatalogFrame";
// Shared styles first, so the section styles can override them.
import "~/styles/directory-why.css";
import "~/styles/directory-promise.css";

const { starter, growth } = DIRECTORY_PLANS;

const timeline = [
  ["Today", "You pay once"],
  ["Next", "We start, you connect your email"],
  ["Over a few days", "We submit"],
  ["For 30 days", "We check for live links"],
] as const;

const neverPromised = [
  [
    "Page one of Google.",
    "Rankings depend on your market and your site.",
    RiLineChartLine,
  ],
  [
    "Customers from day one.",
    "Directories bring visitors. Your website turns them into customers.",
    RiUserAddLine,
  ],
  [
    "A yes from every directory.",
    "Each one reviews your product and decides for itself.",
    RiVerifiedBadgeLine,
  ],
  [
    "When each one publishes.",
    "Some list you in days, others take weeks.",
    RiTimeLine,
  ],
] as const;

// A 36-point starburst, rounded so server and browser markup match.
const burst = Array.from({ length: 72 }, (_, i) => {
  const angle = (i * Math.PI) / 36;
  const radius = i % 2 ? 90 : 99;
  return `${(100 + radius * Math.cos(angle)).toFixed(1)},${(100 + radius * Math.sin(angle)).toFixed(1)}`;
}).join(" ");

function Seal() {
  return (
    <svg className="promise-seal" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id="seal-fill" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#ff7d3c" />
          <stop offset="1" stopColor="#e9580b" />
        </linearGradient>
        <path id="seal-ring" d="M100 173a73 73 0 1 1 .1 0" fill="none" />
      </defs>
      <polygon points={burst} fill="url(#seal-fill)" />
      <circle className="promise-seal-stitch" cx="100" cy="100" r="86" />
      <text className="promise-seal-ring">
        <textPath href="#seal-ring" textLength="452">
          EVERY DIRECTORY • EVERY STATUS • EVERY LIVE LINK •
        </textPath>
      </text>
      <circle cx="100" cy="100" r="60" fill="white" />
      <text className="promise-seal-value" x="100" y="108">
        100%
      </text>
      <text className="promise-seal-label" x="101" y="126">
        TRACKED
      </text>
    </svg>
  );
}

/** What the order includes, then what it can't guarantee. */
export function DirectoryPromise({
  onStart,
}: {
  onStart: (plan: DirectoryPlan) => void;
}) {
  return (
    <>
      <section className="why promise" aria-labelledby="promise-title">
        <div className="promise-card">
          <Seal />
          <div>
            <p className="why-label">Nothing hidden</p>
            <h2 id="promise-title">
              Know where every submission stands. <em>No guessing.</em>
            </h2>
            <p className="promise-text">
              Each directory in your plan gets its own status on your dashboard.
              Live ones come with the link. If one can’t list you, we tell you
              why.
            </p>
            <ol className="promise-steps">
              {timeline.map(([when, what]) => (
                <li key={when}>
                  <span>{when}</span>
                  <strong>{what}</strong>
                </li>
              ))}
            </ol>
            <div className="promise-actions">
              <button type="button" onClick={() => onStart("growth")}>
                Submit to {growth.directoryCount} directories
                <RiArrowRightLine aria-hidden="true" />
              </button>
              <a href="/refund-policy">Read the refund policy</a>
            </div>
          </div>
        </div>
      </section>
      <section className="why talk" aria-labelledby="talk-title">
        <p className="why-label">Straight talk</p>
        <h2 id="talk-title">
          What we will <em>never</em> promise you.
        </h2>
        <p className="why-intro">
          We handle the submissions. What they turn into depends on the
          directories and your product.
        </p>
        <ul className="talk-grid">
          {neverPromised.map(([title, text, Icon]) => (
            <li key={title}>
              <Icon aria-hidden="true" />
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="talk-promise">
          <RiShieldCheckLine aria-hidden="true" />
          <span>
            <strong>What we do promise:</strong> we work through every directory
            in your package and show you the result of each one.
          </span>
        </p>
      </section>
    </>
  );
}

/** Closing call to action, above the footer. */
export function DirectoryCta({
  listings,
  website,
  onWebsiteChange,
  onSubmit,
  onStart,
}: {
  listings: CatalogListing[];
  website: string;
  onWebsiteChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onStart: (plan: DirectoryPlan) => void;
}) {
  const logos = listings
    .filter((listing) => listing.icon.startsWith("/"))
    .sort((a, b) => b.score - a.score)
    .slice(0, 16);
  return (
    <section className="why cta" aria-labelledby="cta-title">
      <div className="cta-card">
        <p className="why-label">Your submissions, done for you</p>
        <h2 id="cta-title">
          Submit to {growth.directoryCount} directories{" "}
          <em>without the forms.</em>
        </h2>
        <p className="why-intro">
          One payment of ${growth.price}. We fill in the forms and confirm the
          emails.
        </p>
        <div className="promise-actions">
          <button type="button" onClick={() => onStart("growth")}>
            Submit to {growth.directoryCount} directories
            <RiArrowRightLine aria-hidden="true" />
          </button>
          <button
            type="button"
            className="cta-alt"
            onClick={() => onStart("starter")}
          >
            or {starter.directoryCount} for ${starter.price}
          </button>
        </div>
        <div className="cta-start">
          <p>
            Or start with your website. You check the details before paying.
          </p>
          <form onSubmit={onSubmit}>
            <RiGlobalLine aria-hidden="true" />
            <input
              aria-label="Product website"
              type="text"
              inputMode="url"
              required
              maxLength={500}
              placeholder="yourproduct.com"
              value={website}
              onChange={(event) => {
                event.target.setCustomValidity("");
                onWebsiteChange(event.target.value);
              }}
            />
            <button>
              Start submission <RiArrowRightLine aria-hidden="true" />
            </button>
          </form>
          <div className="cta-logos">
            <div aria-hidden="true">
              {logos.map((listing) => (
                <ListingIcon key={listing.slug} listing={listing} />
              ))}
            </div>
            <a href="#directory-list">
              <strong>{listings.length} directories</strong> to browse in our
              catalog
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
