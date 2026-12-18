"use client";

import { Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { DIRECTORY_PLANS } from "~/config/directory-service";

/** [name, domain, needs an account] in the order orders use them. */
export type SubmissionSiteRow = [string, string, boolean];

const STARTER = DIRECTORY_PLANS.starter.directoryCount;
const GROWTH = DIRECTORY_PLANS.growth.directoryCount;

function planOf(position: number) {
  if (position <= STARTER) return { key: "both", label: "Both plans" };
  if (position <= GROWTH) return { key: "growth", label: `${GROWTH} plan` };
  return { key: "reserve", label: "Reserve" };
}

/**
 * Every directory the submission service uses, best first, in a box that
 * scrolls on its own so the page stays short.
 */
export function DirectoryFullList({ sites }: { sites: SubmissionSiteRow[] }) {
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query.trim().toLowerCase());
  const rows = sites
    .map((site, index) => ({ site, position: index + 1 }))
    .filter(
      ({ site: [name, domain] }) =>
        !search ||
        name.toLowerCase().includes(search) ||
        domain.includes(search),
    );

  return (
    <section
      id="all-directories"
      className="directory-catalog directory-full"
      aria-labelledby="all-directories-title"
    >
      <div className="directory-heading">
        <div>
          <h2 id="all-directories-title">
            All {sites.length} directories we submit to
          </h2>
          <p>
            In the order we use them. The {STARTER} plan gets the first{" "}
            {STARTER}, the {GROWTH} plan the first {GROWTH}. Reserves move up
            for new orders when a directory above is switched off.
          </p>
        </div>
      </div>
      <div className="directory-panel">
        <div className="directory-toolbar">
          <label className="directory-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search all directories</span>
            <input
              type="search"
              placeholder={`Search ${sites.length} directories…`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <div
          className="directory-full-scroll"
          tabIndex={0}
          role="region"
          aria-label={`All ${sites.length} directories, scrollable`}
        >
          <table className="directory-full-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Directory</th>
                <th scope="col">Submission</th>
                <th scope="col">Included in</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ site: [name, domain, account], position }) => {
                const plan = planOf(position);
                return (
                  <tr key={domain}>
                    <td className="directory-full-position">{position}</td>
                    <td>
                      <strong>{name}</strong>
                      <a
                        href={`https://${domain}`}
                        target="_blank"
                        rel="nofollow noreferrer"
                      >
                        {domain}
                      </a>
                    </td>
                    <td>
                      <span className="directory-full-tag">
                        {account ? "Sign-up" : "Open form"}
                      </span>
                    </td>
                    <td>
                      <span
                        className="directory-full-plan"
                        data-plan={plan.key}
                      >
                        {plan.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={4} className="directory-full-empty">
                    No directory matches “{query.trim()}”.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="directory-results">
          <span aria-live="polite">
            {search
              ? `${rows.length} of ${sites.length} directories`
              : `${sites.length} directories. Scroll the list to see them all.`}
          </span>
        </div>
      </div>
    </section>
  );
}
