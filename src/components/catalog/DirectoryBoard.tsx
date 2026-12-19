"use client";

import type { CatalogListing } from "@prisma/client";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ExternalLink,
  Globe2,
  Search,
  X,
} from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ListingIcon } from "./CatalogFrame";
import { availableLists } from "~/config/directory-lists";

import { RiArrowDownLine, RiArrowRightLine } from "react-icons/ri";
import { LaunchHeader } from "./LaunchHeader";
import { LaunchFooter } from "./LaunchFooter";
import { DirectoryGuide, ExampleReport } from "./DirectoryGuide";
import { DirectoryCta } from "./DirectoryPromise";
import { DirectoryWhy } from "./DirectoryWhy";
import { DirectoryFullList, type SubmissionSiteRow } from "./DirectoryFullList";
import { DirectoryOrderDialog } from "./DirectoryOrderDialog";
import {
  DIRECTORY_PLANS,
  type DirectoryPlan,
} from "~/config/directory-service";
import "~/styles/launches.css";
import "~/styles/directories.css";
import "~/styles/directory-full.css";

function Segments({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="directory-segments" role="group" aria-label={label}>
      {["", ...options].map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {option || "Any"}
        </button>
      ))}
    </div>
  );
}

export function DirectoryBoard({
  listings,
  initialOpen,
  initialUrl,
  initialPlan,
  submissionSites,
}: {
  listings: CatalogListing[];
  submissionSites: SubmissionSiteRow[];
  initialOpen: boolean;
  initialUrl: string;
  initialPlan: DirectoryPlan;
}) {
  const [website, setWebsite] = useState(initialUrl);
  const [plan, setPlan] = useState<DirectoryPlan>(initialPlan);
  const [fetchKey, setFetchKey] = useState(0);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [pricing, setPricing] = useState("");
  const [linkType, setLinkType] = useState("");
  const [sort, setSort] = useState("rating");
  const dialog = useRef<HTMLDialogElement>(null);

  // After signing in, people come back here with their URL.
  useEffect(() => {
    if (initialOpen && !dialog.current?.open) {
      dialog.current?.showModal();
      if (initialUrl) setFetchKey((key) => key + 1);
    }
  }, [initialOpen, initialUrl]);

  const categories = [
    ...new Set(listings.map((listing) => listing.category)),
  ].sort();
  const isSample = listings.some((listing) => listing.sample);

  const visible = listings
    .filter((listing) => {
      const text =
        `${listing.name} ${listing.category} ${listing.description} ${listing.website}`.toLowerCase();
      return (
        text.includes(query.trim().toLowerCase()) &&
        (!category || listing.category === category) &&
        (!pricing ||
          listing.pricing?.toLowerCase().includes(pricing.toLowerCase())) &&
        (!linkType || listing.linkType === linkType)
      );
    })
    .sort((a, b) =>
      sort === "name" ? a.name.localeCompare(b.name) : b.score - a.score,
    );

  const lists = availableLists(listings);
  const freeCount = listings.filter((listing) =>
    listing.pricing?.startsWith("Free"),
  ).length;
  const filtered = Boolean(query || category || pricing || linkType);

  function clearFilters() {
    setQuery("");
    setCategory("");
    setPricing("");
    setLinkType("");
  }

  function beginRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = event.currentTarget.querySelector("input")!;
    const value = website.trim();
    try {
      const url = new URL(value.includes("://") ? value : "https://" + value);
      if (
        !["https:", "http:"].includes(url.protocol) ||
        !url.hostname.includes(".") ||
        url.username ||
        url.password
      )
        throw new Error();
      setWebsite(url.href);
      openSubmission(true);
    } catch {
      field.setCustomValidity("Enter a public website such as example.com");
      field.reportValidity();
    }
  }
  function openSubmission(fetch = false) {
    if (!dialog.current?.open) dialog.current?.showModal();
    if (fetch) setFetchKey((key) => key + 1);
  }

  function startPlan(selected: DirectoryPlan) {
    setPlan(selected);
    openSubmission(Boolean(website));
  }

  function closeSubmission() {
    const url = new URL(window.location.href);
    if (url.searchParams.has("submit") || url.searchParams.has("url")) {
      url.searchParams.delete("submit");
      url.searchParams.delete("url");
      window.history.replaceState(null, "", url);
    }
  }

  return (
    <main className="launch-page directory-page" id="top">
      <section className="weekly-feed">
        <LaunchHeader />
        <nav className="directory-jump" aria-label="On this page">
          <a href="#directory-list">Catalog</a>
          <a href="#all-directories">Full list</a>
          <a href="#how">How it works</a>
          <a href="#plans">Plans</a>
          <a href="#faq">FAQ</a>
        </nav>
        <section className="directory-intro">
          <div className="directory-pitch">
            <h1>
              Get your SaaS listed in <em>startup directories.</em>
            </h1>
            <p>
              Paste your website and we submit your product for you: sign-ups,
              email confirmations and forms included. Choose{" "}
              {DIRECTORY_PLANS.starter.directoryCount} directories for $
              {DIRECTORY_PLANS.starter.price} or{" "}
              {DIRECTORY_PLANS.growth.directoryCount} for $
              {DIRECTORY_PLANS.growth.price}. One-time payment.
            </p>
            <form onSubmit={beginRequest}>
              <Globe2 size={18} aria-hidden="true" />
              <input
                aria-label="Product website"
                type="text"
                inputMode="url"
                required
                maxLength={500}
                placeholder="yourproduct.com"
                value={website}
                onChange={(e) => {
                  e.target.setCustomValidity("");
                  setWebsite(e.target.value);
                }}
              />
              <button>
                Start submission <RiArrowRightLine aria-hidden="true" />
              </button>
            </form>
            <a className="directory-browse" href="#directory-list">
              Browse {listings.length} directories
              {freeCount > 0 && `, ${freeCount} free to submit`}
              <RiArrowDownLine aria-hidden="true" />
            </a>
          </div>
          <ExampleReport listings={listings} />
        </section>
        <DirectoryWhy listings={listings} />
        <section
          id="directory-list"
          className="directory-catalog"
          aria-labelledby="directory-title"
        >
          <div className="directory-heading">
            <div>
              <h2 id="directory-title">Directory catalog</h2>
              <p>Search, filter, and find the right place to launch.</p>
            </div>
            {isSample && (
              <span className="directory-sample">Sample listings</span>
            )}
          </div>

          <div
            className="directory-categories"
            role="group"
            aria-label="Directory category"
          >
            {["", ...categories].map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={category === item}
                onClick={() => setCategory(item)}
              >
                {item || "All"}
                <span>
                  {item
                    ? listings.filter((listing) => listing.category === item)
                        .length
                    : listings.length}
                </span>
              </button>
            ))}
          </div>

          <div className="directory-panel">
            <div className="directory-toolbar">
              <label className="directory-search">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">Search directories</span>
                <input
                  type="search"
                  placeholder="Search directories…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <Segments
                label="Directory pricing"
                options={["Free", "Paid"]}
                value={pricing}
                onChange={setPricing}
              />
              <Segments
                label="Directory link type"
                options={["Dofollow", "Conditional", "Nofollow"]}
                value={linkType}
                onChange={setLinkType}
              />
              <label className="directory-sort">
                <span className="sr-only">Sort directories</span>
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
                >
                  <option value="rating">Highest DR</option>
                  <option value="name">Name A–Z</option>
                </select>
                <ChevronDown size={14} aria-hidden="true" />
              </label>
            </div>

            <table className="directory-table">
              <thead>
                <tr>
                  <th scope="col">Directory</th>
                  <th scope="col">Pricing</th>
                  <th scope="col">Link type</th>
                  <th scope="col">
                    <abbr title="Domain Rating by Ahrefs, from 0 to 100">
                      DR
                    </abbr>
                  </th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((listing) => (
                  <tr key={listing.slug}>
                    <td className="directory-cell-name">
                      <div>
                        <ListingIcon listing={listing} />
                        <div>
                          <h3>
                            {listing.sample ? (
                              listing.name
                            ) : (
                              <a
                                href={listing.website}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {listing.name}{" "}
                                <ExternalLink size={13} aria-hidden="true" />
                              </a>
                            )}
                            <span>{listing.category}</span>
                          </h3>
                          <p>{listing.description}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span
                        className="directory-tag"
                        data-kind={listing.pricing}
                      >
                        {listing.pricing ?? "Not listed"}
                      </span>
                    </td>
                    <td>
                      <span
                        className="directory-tag"
                        data-kind={listing.linkType}
                      >
                        {listing.linkType ?? "Not confirmed"}
                      </span>
                    </td>
                    <td>
                      <span className="directory-rating">
                        {listing.score}
                        <i aria-hidden="true">
                          <i
                            style={{
                              width: `${Math.max(0, Math.min(100, listing.score))}%`,
                            }}
                          />
                        </i>
                      </span>
                    </td>
                    <td className="directory-cell-action">
                      <button
                        type="button"
                        aria-label={`Submit to ${listing.name}`}
                        onClick={() => openSubmission(false)}
                      >
                        Submit <ArrowUpRight size={14} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
                {!visible.length && (
                  <tr>
                    <td colSpan={5} className="directory-empty">
                      <strong>No directories match these filters</strong>
                      <p>Try a different search or clear the filters.</p>
                      <button type="button" onClick={clearFilters}>
                        Clear filters
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="directory-results">
              <span aria-live="polite">
                Showing {visible.length} of {listings.length} directories
              </span>
              {filtered && visible.length > 0 && (
                <button type="button" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          </div>
          <p className="directory-note">
            DR is{" "}
            <a href="https://ahrefs.com" target="_blank" rel="noreferrer">
              Domain Rating by Ahrefs
            </a>
            . Conditional links are followed only with a paid plan, a badge,
            verification or a top ranking. Checked December 2026. Directories
            can change their terms.
          </p>
          {lists.length > 0 && (
            <nav className="directory-list-links" aria-label="Directory lists">
              <span>Lists:</span>
              {lists.map((list) => (
                <Link key={list.slug} href={`/directories/${list.slug}`}>
                  {list.label}
                </Link>
              ))}
            </nav>
          )}
        </section>
        <DirectoryFullList sites={submissionSites} />
        <DirectoryGuide onStart={startPlan} />
        <DirectoryCta
          listings={listings}
          website={website}
          onWebsiteChange={setWebsite}
          onSubmit={beginRequest}
          onStart={startPlan}
        />
        <LaunchFooter />
      </section>
      <div className="catalog-shell dialog-shell">
        <DirectoryOrderDialog
          dialog={dialog}
          website={website}
          setWebsite={setWebsite}
          plan={plan}
          onPlanChange={(next) => next !== "free" && setPlan(next)}
          fetchKey={fetchKey}
          onClosed={closeSubmission}
        />
      </div>
    </main>
  );
}
