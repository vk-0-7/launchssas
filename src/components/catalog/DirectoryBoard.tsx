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
import { ListingIcon } from "./CatalogFrame";

import { RiArrowDownLine, RiArrowRightLine } from "react-icons/ri";
import { LaunchHeader } from "./LaunchHeader";
import { LaunchFooter } from "./LaunchFooter";
import { DirectoryGuide, ExampleReport } from "./DirectoryGuide";
import "~/styles/launches.css";
import "~/styles/directories.css";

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
}: {
  listings: CatalogListing[];
  initialOpen: boolean;
}) {
  const [website, setWebsite] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [pricing, setPricing] = useState("");
  const [linkType, setLinkType] = useState("");
  const [sort, setSort] = useState("rating");
  const [selected, setSelected] = useState<CatalogListing>();
  const [status, setStatus] = useState<
    "idle" | "pending" | "success" | "error"
  >("idle");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (initialOpen && !dialog.current?.open) dialog.current?.showModal();
  }, [initialOpen]);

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
      openSubmission();
    } catch {
      field.setCustomValidity("Enter a public website such as example.com");
      field.reportValidity();
    }
  }
  function openSubmission(listing?: CatalogListing) {
    setSelected(listing);
    setStatus("idle");
    setError("");
    dialog.current?.showModal();
  }

  function closeSubmission() {
    const url = new URL(window.location.href);
    if (url.searchParams.has("submit")) {
      url.searchParams.delete("submit");
      window.history.replaceState(null, "", url);
    }
    dialog.current?.querySelector("form")?.reset();
    if (status === "success") setWebsite("");
    setSelected(undefined);
    setStatus("idle");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setStatus("pending");
    setError("");
    try {
      const response = await fetch("/api/directories/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productName: data.get("productName"),
          website: data.get("website"),
          email: data.get("email"),
          directorySlug: selected?.slug,
        }),
      });
      const payload = (await response.json()) as { message?: string };
      if (!response.ok)
        throw new Error(payload.message ?? "Your request could not be saved.");
      setStatus("success");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Your request could not be saved.",
      );
      setStatus("error");
    }
  }

  return (
    <main className="launch-page directory-page" id="top">
      <section className="weekly-feed">
        <LaunchHeader />
        <nav className="directory-jump" aria-label="On this page">
          <a href="#directory-list">Catalog</a>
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
              Start with your website. Request a listing or browse the catalog
              to find directories that fit your product.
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
                        onClick={() => openSubmission(listing)}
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
        </section>
        <DirectoryGuide />
        <LaunchFooter />
      </section>
      <div className="catalog-shell dialog-shell">
        <dialog
          ref={dialog}
          className="catalog-dialog"
          aria-labelledby="submission-title"
          onClose={closeSubmission}
          onCancel={(event) => {
            if (status === "pending") event.preventDefault();
          }}
        >
          <div className="catalog-dialog-body">
            <button
              type="button"
              className="catalog-dialog-close"
              aria-label="Close submission"
              disabled={status === "pending"}
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
            {status === "success" ? (
              <>
                <span className="catalog-aside-icon">
                  <Check size={22} aria-hidden="true" />
                </span>
                <h2 id="submission-title">Request received</h2>
                <p>Your submission request is saved for review.</p>
                <button
                  type="button"
                  className="catalog-button catalog-primary"
                  onClick={() => dialog.current?.close()}
                >
                  Back to directories <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <>
                {selected && <ListingIcon listing={selected} />}
                <h2 id="submission-title">Submit a product</h2>
                <p>
                  {selected
                    ? `Request a listing on ${selected.name}.`
                    : "Send your product details for directory submission review."}
                </p>
                <form
                  onSubmit={(event) => void submit(event)}
                  aria-busy={status === "pending"}
                >
                  <label>
                    Product name
                    <input
                      name="productName"
                      placeholder="Your product"
                      required
                      minLength={2}
                      maxLength={100}
                    />
                  </label>
                  <label>
                    Website URL
                    <input
                      name="website"
                      key={website}
                      defaultValue={website}
                      type="url"
                      placeholder="https://yourproduct.com"
                      required
                      maxLength={500}
                    />
                  </label>
                  <label>
                    Contact email
                    <input
                      name="email"
                      type="email"
                      placeholder="you@yourproduct.com"
                      required
                      maxLength={254}
                      autoComplete="email"
                    />
                  </label>
                  <p className="catalog-form-note">
                    Your details are saved as a request for review.
                  </p>
                  {error && (
                    <p className="catalog-form-error" role="alert">
                      {error}
                    </p>
                  )}
                  <button
                    className="catalog-button catalog-primary"
                    type="submit"
                    disabled={status === "pending"}
                  >
                    {status === "pending"
                      ? "Saving…"
                      : "Send submission request"}{" "}
                    <ArrowUpRight size={17} aria-hidden="true" />
                  </button>
                </form>
              </>
            )}
          </div>
        </dialog>
      </div>
    </main>
  );
}
