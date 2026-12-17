"use client";
import {
  FIRST_WEEK,
  WEEK_MS,
  weekLabel,
  isInLaunchWeek,
} from "~/lib/launch-week";
import type { CatalogListing } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";

import { useEffect, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { UpvoteButton } from "./UpvoteButton";
import { LaunchShell, Rank, scrollToFeed } from "./LaunchShell";
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiArrowUpLine,
  RiChat1Line,
  RiPriceTag3Line,
  RiVerifiedBadgeFill,
} from "react-icons/ri";
import { LaunchFooter } from "./LaunchFooter";
import { ListingIcon } from "./CatalogFrame";
import { HomeMobileExtras, type Winner } from "./HomeMobileExtras";

const byRank = (a: CatalogListing, b: CatalogListing) =>
  Number(b.featured) - Number(a.featured) || b.score - a.score;
function productIcon(item: CatalogListing, size: number) {
  if (item.icon.startsWith("data:image/webp;"))
    return (
      <Image src={item.icon} unoptimized alt="" width={size} height={size} />
    );
  return <ListingIcon listing={item} />;
}

export function ProductBoard({
  listings,
  initial,
}: {
  listings: CatalogListing[];
  initial: {
    catalog: boolean;
    week: number;
    latestWeek: number;
    query: string;
  };
}) {
  const latestWeek = initial.latestWeek;
  const [week, setWeek] = useState(initial.week);
  const [query, setQuery] = useState(initial.query);
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id;
  const [votedIds, setVotedIds] = useState<string[]>([]);
  const liveIds = listings.map((item) => item.slug).join(",");
  useEffect(() => {
    setVotedIds([]);
    if (!userId || !liveIds) return;
    const controller = new AbortController();
    void fetch("/api/products/votes?ids=" + liveIds, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : { voted: [] }))
      .then((data: { voted: string[] }) => setVotedIds(data.voted))
      .catch(() => undefined);
    return () => controller.abort();
  }, [userId, liveIds]);
  const [catalog, setCatalog] = useState(initial.catalog);
  const [featured, setFeatured] = useState(false);
  const [sort, setSort] = useState("popular");
  const [category, setCategory] = useState("");
  function changeWeek(value: number) {
    setWeek(value);
    setCatalog(false);
    setQuery("");
    setCategory("");
    setFeatured(false);
    setSort("popular");
  }
  const weekRows = (value: number) =>
    listings.filter((item) => isInLaunchWeek(item.launchedAt, value));
  const rows = catalog ? listings : weekRows(week);
  const winners: Winner[] = weekRows(latestWeek - WEEK_MS)
    .sort(byRank)
    .slice(0, 3)
    .map((item) => ({
      key: item.slug,
      name: item.name,
      description: item.description,
      href: item.icon.startsWith("data:image/webp;")
        ? "/products/" + item.slug
        : null,
      icon: productIcon(item, 40),
    }));
  function showWeek(value: number) {
    changeWeek(value);
    scrollToFeed();
  }
  const visible = rows
    .filter(
      (item) =>
        (!featured || item.featured) &&
        (!category || item.category === category) &&
        [item.name, item.description, item.category]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "name" ? a.name.localeCompare(b.name) : byRank(a, b),
    );
  return (
    <LaunchShell
      className="home-page"
      feed={{ changeWeek, setCatalog, latestWeek }}
    >
      {catalog ? (
        <div className="catalog-options">
          <button onClick={() => setFeatured(false)} aria-pressed={!featured}>
            All launches
          </button>
          <button onClick={() => setFeatured(true)} aria-pressed={featured}>
            Featured
          </button>
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>
            {[...new Set(listings.map((p) => p.category))].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <select
            aria-label="Sort"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="popular">Most popular</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
      ) : (
        <nav className="weeks" aria-label="Launch week">
          <button
            aria-label="Previous week"
            disabled={week <= FIRST_WEEK}
            onClick={() => changeWeek(week - WEEK_MS)}
          >
            <RiArrowLeftSLine />
          </button>
          {Array.from(
            { length: 7 },
            (_, i) => Math.max(FIRST_WEEK, week - 3 * WEEK_MS) + i * WEEK_MS,
          ).map((value) => (
            <button
              key={value}
              disabled={value > latestWeek}
              aria-current={week === value ? "page" : undefined}
              onClick={() => changeWeek(value)}
            >
              {weekLabel(value)}
            </button>
          ))}
          <button
            aria-label="Next week"
            disabled={week >= latestWeek}
            onClick={() => changeWeek(week + WEEK_MS)}
          >
            <RiArrowRightSLine />
          </button>
        </nav>
      )}
      <ol>
        {visible.map((item, index) => (
          <li key={item.slug} className="launch-row" data-rank={index + 1}>
            <Rank rank={index + 1} />
            {productIcon(item, 48)}
            <div className="row-copy">
              <h2>
                {item.icon.startsWith("data:image/webp;") ? (
                  <Link href={"/products/" + item.slug}>{item.name}</Link>
                ) : (
                  <a href={item.website} target="_blank" rel="noreferrer">
                    {item.name}
                  </a>
                )}
                {item.featured && <RiVerifiedBadgeFill />}
              </h2>
              <p>{item.description}</p>
              <div>
                <Link
                  className="row-comments"
                  href={"/products/" + item.slug + "#comments"}
                  aria-label={`${item.comments} comments on ${item.name}`}
                >
                  <RiChat1Line />
                  {item.comments}
                </Link>
                {item.category && (
                  <>
                    <RiPriceTag3Line />
                    <span>{item.category}</span>
                  </>
                )}
              </div>
            </div>
            <UpvoteButton
              productId={item.slug}
              name={item.name}
              score={item.score}
              voted={votedIds.includes(item.slug)}
            />
          </li>
        ))}
      </ol>
      {!visible.length &&
        (rows.length || query ? (
          <p className="empty-results">No products found.</p>
        ) : (
          <p className="empty-results">
            {!catalog && week < latestWeek
              ? "No launches that week."
              : "No launches yet."}{" "}
            <Link href="/dashboard/product/new">Launch your product</Link>
          </p>
        ))}
      <HomeMobileExtras
        winners={winners}
        onFullBoard={() => showWeek(latestWeek - WEEK_MS)}
        weekLink={
          !catalog && week === latestWeek
            ? latestWeek > FIRST_WEEK && {
                label: "See last week’s launches",
                onClick: () => showWeek(latestWeek - WEEK_MS),
              }
            : {
                label: "Back to this week’s launches",
                onClick: () => showWeek(latestWeek),
              }
        }
      />
      <LaunchFooter />
    </LaunchShell>
  );
}
