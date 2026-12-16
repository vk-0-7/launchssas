"use client";
import { WEEK_MS, weekLabel, isInLaunchWeek } from "~/lib/launch-week";
import type { CatalogListing } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";

import { Fragment, useEffect, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { UpvoteButton } from "./UpvoteButton";
import { LaunchShell, logo, Rank } from "./LaunchShell";
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiArrowUpLine,
  RiChat1Line,
  RiPriceTag3Line,
  RiStarFill,
  RiVerifiedBadgeFill,
} from "react-icons/ri";
import { launchPreview, previousLaunches } from "~/config/launch-preview";
import { LaunchFooter } from "./LaunchFooter";
import { ListingIcon } from "./CatalogFrame";
import { HomeMobileExtras, type Winner } from "./HomeMobileExtras";

type Row = {
  slug: string;
  name: string;
  description: string;
  website: string;
  icon: string;
  tone: string;
  art: boolean;
  sample: boolean;
  featured: boolean;
  score: number;
};
const byRank = (a: Row, b: Row) =>
  Number(b.featured && !b.art) - Number(a.featured && !a.art) ||
  b.score - a.score;
function productIcon(item: Row, size: number) {
  if (item.art) return logo(item.name, size);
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
  const demo = listings.some((item) => item.sample);
  const [week, setWeek] = useState(initial.week);
  const [query, setQuery] = useState(initial.query);
  // Preview votes for sample rows only; real launches use saved upvotes.
  const [votes, setVotes] = useState<string[]>([]);
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id;
  const [votedIds, setVotedIds] = useState<string[]>([]);
  const liveIds = listings
    .filter((item) => !item.sample)
    .map((item) => item.slug)
    .join(",");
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
  const products = listings.map((item) => ({
    ...item,
    rating: 0,
    art: false,
  }));
  const preview = launchPreview.map(
    (
      [name, domain, description, category, score, rating, comments],
      index,
    ) => ({
      name,
      slug: domain,
      description,
      category,
      score,
      rating,
      comments,
      website: "https://" + domain,
      art: true,
      featured: index < 2,
      sample: false,
      icon: "",
      tone: "",
    }),
  );
  const lastWeek = previousLaunches.map(
    ([name, description, score], index) => ({
      name,
      slug: name,
      description,
      score: Number(score),
      category: "",
      rating: 0,
      comments: 0,
      website: "",
      art: true,
      featured: index < 2,
      sample: false,
      icon: "",
      tone: "",
    }),
  );
  const samples = products.filter((item) => item.sample);
  const live = products.filter((item) => !item.sample);
  const archives = [samples.slice(4), samples.slice(0, 4), lastWeek, preview];
  const weekRows = (value: number) => [
    ...live.filter((item) => isInLaunchWeek(item.launchedAt, value)),
    ...(demo
      ? (archives[3 + Math.round((value - latestWeek) / WEEK_MS)] ?? [])
      : []),
  ];
  const rows = catalog ? products : weekRows(week);
  const winners: Winner[] = weekRows(latestWeek - WEEK_MS)
    .sort(byRank)
    .slice(0, 3)
    .map((item) => ({
      key: item.slug,
      name: item.name,
      description: item.description,
      href:
        !item.art && item.icon.startsWith("data:image/webp;")
          ? "/products/" + item.slug
          : null,
      icon: productIcon(item, 40),
    }));
  function showWeek(value: number) {
    changeWeek(value);
    window.scrollTo(0, 0);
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
    .map((item) => ({
      ...item,
      score:
        item.score +
        Number((item.sample || item.art) && votes.includes(item.slug)),
    }))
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
            {[...new Set(products.map((p) => p.category))].map((value) => (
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
            disabled={week <= latestWeek - 52 * WEEK_MS}
            onClick={() => changeWeek(week - WEEK_MS)}
          >
            <RiArrowLeftSLine />
          </button>
          {Array.from({ length: 7 }, (_, i) => week + (i - 3) * WEEK_MS).map(
            (value) => (
              <button
                key={value}
                disabled={value > latestWeek}
                aria-current={week === value ? "page" : undefined}
                onClick={() => changeWeek(value)}
              >
                {weekLabel(value)}
              </button>
            ),
          )}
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
          <Fragment key={item.slug}>
            <li className="launch-row" data-rank={index + 1}>
              <Rank rank={index + 1} />
              {productIcon(item, 48)}
              <div className="row-copy">
                <h2>
                  {item.sample || !item.website ? (
                    item.name
                  ) : item.icon.startsWith("data:image/webp;") ? (
                    <Link href={"/products/" + item.slug}>{item.name}</Link>
                  ) : (
                    <a href={item.website} target="_blank" rel="noreferrer">
                      {item.name}
                    </a>
                  )}
                  {(item.art || (!item.sample && item.featured)) && (
                    <RiVerifiedBadgeFill />
                  )}
                </h2>
                <p>{item.description}</p>
                <div>
                  {(item.sample || item.art) && (
                    <>
                      <RiStarFill className={item.rating ? "rated" : ""} />
                      {item.rating ? (
                        <>
                          <strong>{item.rating.toFixed(1)}</strong> · 1
                        </>
                      ) : (
                        "Review"
                      )}
                    </>
                  )}
                  {item.sample || item.art ? (
                    <>
                      <RiChat1Line />
                      {item.comments}
                    </>
                  ) : (
                    <Link
                      className="row-comments"
                      href={"/products/" + item.slug + "#comments"}
                      aria-label={`${item.comments} comments on ${item.name}`}
                    >
                      <RiChat1Line />
                      {item.comments}
                    </Link>
                  )}
                  {item.category && (
                    <>
                      <RiPriceTag3Line />
                      <span>{item.category}</span>
                    </>
                  )}
                </div>
              </div>
              {item.sample || item.art ? (
                <button
                  className="upvote"
                  aria-label={`Upvote ${item.name}`}
                  aria-pressed={votes.includes(item.slug)}
                  onClick={() =>
                    setVotes((old) =>
                      old.includes(item.slug)
                        ? old.filter((v) => v !== item.slug)
                        : [...old, item.slug],
                    )
                  }
                >
                  <RiArrowUpLine />
                  {item.score}
                </button>
              ) : (
                <UpvoteButton
                  productId={item.slug}
                  name={item.name}
                  score={item.score}
                  voted={votedIds.includes(item.slug)}
                />
              )}
            </li>
            {index === 2 &&
              !query &&
              !catalog &&
              demo &&
              week === latestWeek && (
                <li>
                  <a className="sponsor" href="https://mantratimer.app/">
                    <small>Sponsored</small>
                    <div>
                      Focus on your mantra, not distractions.
                      <span>Mantra Meditation Timer</span>
                    </div>
                    {logo("Mantra Meditation Timer", 81)}
                  </a>
                </li>
              )}
          </Fragment>
        ))}
      </ol>
      {!visible.length && <p className="empty-results">No products found.</p>}
      {demo && (
        <p className="demo-note">Sample rankings · Votes are previews</p>
      )}
      <HomeMobileExtras
        winners={winners}
        onFullBoard={() => showWeek(latestWeek - WEEK_MS)}
        weekLink={
          !catalog && week === latestWeek
            ? {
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
