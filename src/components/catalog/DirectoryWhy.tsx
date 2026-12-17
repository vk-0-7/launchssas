import type { CatalogListing } from "@prisma/client";
import { useState, type CSSProperties } from "react";
import "~/styles/directory-why.css";

// Each figure was checked against its source page in December 2026.
const stats = [
  [
    "3.8",
    "x",
    "more backlinks for Google’s #1 result than for #2 to #10",
    "Backlinko, 2025",
    "https://backlinko.com/search-engine-ranking",
  ],
  [
    "85",
    "%",
    "of brand mentions in AI search come from third-party pages",
    "AirOps, 2025",
    "https://www.airops.com/report/the-2026-state-of-ai-search",
  ],
  [
    "10",
    "x",
    "more AI Overview mentions for the brands other sites mention most",
    "Ahrefs, 2025",
    "https://ahrefs.com/blog/ai-overview-brand-correlation/",
  ],
  [
    "34.5",
    "%",
    "of AI Overviews cite at least one review site",
    "SE Ranking, 2026",
    "https://seranking.com/blog/review-platforms-in-ai-overviews/",
  ],
] as const;

const STRONG_DR = 70;

export function DirectoryWhy({ listings }: { listings: CatalogListing[] }) {
  return (
    <section className="why" aria-labelledby="why-title">
      <p className="why-label">Why listings matter</p>
      <h2 id="why-title">
        Google and AI chatbots look at what <em>other sites</em> say about you.
      </h2>
      <p className="why-intro">
        Each listing is one more site that mentions your product, and one more
        page a chatbot can quote.
      </p>
      <ul className="why-stats">
        {stats.map(([value, unit, text, source, href]) => (
          <li key={source}>
            <strong>
              {source.startsWith("Ahrefs") && <small>up to </small>}
              {value}
              <span>{unit}</span>
            </strong>
            <div>
              <p>{text}</p>
              <a href={href} target="_blank" rel="noreferrer">
                {source}
              </a>
            </div>
          </li>
        ))}
      </ul>
      {listings.length > 4 && <RatingChart listings={listings} />}
    </section>
  );
}

/** Running count of catalog directories from the highest rating down. */
function RatingChart({ listings }: { listings: CatalogListing[] }) {
  const [active, setActive] = useState<number>();
  const total = listings.length;
  const scores = listings.map(({ score }) => score);
  const high = Math.min(100, Math.floor(Math.max(...scores) / 5) * 5 + 5);
  const low = Math.max(0, Math.floor(Math.min(...scores) / 5) * 5);
  const countAt = (dr: number) => scores.filter((score) => score >= dr).length;
  const x = (dr: number) => ((high - dr) / (high - low)) * 100;
  const y = (count: number) => 100 - (count / total) * 100;

  const points = Array.from({ length: high - low + 1 }, (_, i) => high - i);
  const line = points.map((dr) => `${x(dr)},${y(countAt(dr))}`).join(" L");
  const step = [5, 10, 20, 25, 50, 100].find((s) => total / s <= 5) ?? 200;
  const ticks = Array.from(
    { length: Math.floor(total / step) + 1 },
    (_, i) => i * step,
  );
  const strong = countAt(STRONG_DR);
  const showStrong = STRONG_DR > low && STRONG_DR < high;
  const at = (dr: number) =>
    ({ left: `${x(dr)}%`, top: `${y(countAt(dr))}%` }) as CSSProperties;

  return (
    <figure className="why-chart">
      <figcaption>
        <span>Our catalog: {total} directories</span>
        <strong>
          <b>{strong}</b> of {total} have a Domain Rating{" "}
          <em>of {STRONG_DR} or more.</em>
        </strong>
      </figcaption>
      <div className="why-plot">
        {ticks.map((tick) => (
          <span
            key={tick}
            className="why-tick"
            style={{ top: `${y(tick)}%` }}
            aria-hidden="true"
          >
            {tick}
          </span>
        ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="why-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e9580b" stopOpacity="0.3" />
              <stop offset="1" stopColor="#e9580b" stopOpacity="0.03" />
            </linearGradient>
          </defs>
          <path d={`M0,100 L${line} L100,100 Z`} fill="url(#why-fill)" />
          <path className="why-line" d={`M${line}`} />
        </svg>
        {showStrong && (
          <div
            className="why-threshold"
            style={{ left: `${x(STRONG_DR)}%` }}
            aria-hidden="true"
          >
            <span>
              DR {STRONG_DR}+: {strong}
            </span>
          </div>
        )}
        <i className="why-dot" style={at(low)} aria-hidden="true">
          {active === undefined && <span>{total}</span>}
        </i>
        {active !== undefined && (
          <>
            <div
              className="why-cursor"
              style={{ left: `${x(active)}%` }}
              aria-hidden="true"
            />
            <i className="why-dot" style={at(active)} aria-hidden="true" />
            <div
              className="why-tooltip"
              data-flip={x(active) > 60}
              style={at(active)}
              aria-hidden="true"
            >
              <strong>{countAt(active)} directories</strong>
              DR {active} or more
            </div>
          </>
        )}
        {/* A native slider gives the readout keyboard and touch support. */}
        <input
          type="range"
          aria-label="Directories at or above a Domain Rating"
          min={0}
          max={high - low}
          value={high - (active ?? low)}
          aria-valuetext={`${countAt(active ?? low)} directories rated ${active ?? low} or more`}
          onChange={(event) => setActive(high - Number(event.target.value))}
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const ratio = (event.clientX - box.left) / box.width;
            setActive(
              high - Math.round(Math.max(0, Math.min(1, ratio)) * (high - low)),
            );
          }}
          onPointerLeave={() => setActive(undefined)}
          onBlur={() => setActive(undefined)}
        />
      </div>
      <div className="why-axis" aria-hidden="true">
        <span>DR {high}</span>
        <span>DR {low}</span>
      </div>
      <p>
        Running count of directories from the highest Domain Rating (Ahrefs)
        down.
      </p>
    </figure>
  );
}
