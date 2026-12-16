"use client";
import { WEEK_MS, weekLabel, isInLaunchWeek } from "~/lib/launch-week";
import type { CatalogListing } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";

import { Fragment, useState } from "react";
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
  const [votes, setVotes] = useState<string[]>([]);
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
    comments: 0,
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
      website: "https://www.scrolllaunch.com/products/" + name.toLowerCase(),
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
  const current = live.filter((item) => isInLaunchWeek(item.launchedAt, week));
  const sampleRows = demo
    ? (archives[3 + Math.round((week - latestWeek) / WEEK_MS)] ?? [])
    : [];
  const rows = catalog ? products : [...current, ...sampleRows];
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
      score: item.score + Number(votes.includes(item.slug)),
    }))
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : Number(b.featured && !b.art) - Number(a.featured && !a.art) ||
          b.score - a.score,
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
              {item.art ? (
                logo(item.name, 48)
              ) : item.icon.startsWith("data:image/webp;") ? (
                <Image
                  src={item.icon}
                  unoptimized
                  alt=""
                  width={48}
                  height={48}
                />
              ) : (
                <ListingIcon listing={item} />
              )}
              <div className="row-copy">
                <h2>
                  {item.sample ? (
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
                  <RiStarFill className={item.rating ? "rated" : ""} />
                  {item.rating ? (
                    <>
                      <strong>{item.rating.toFixed(1)}</strong> · 1
                    </>
                  ) : (
                    "Review"
                  )}
                  <RiChat1Line />
                  {item.comments}
                  {item.category && (
                    <>
                      <RiPriceTag3Line />
                      <span>{item.category}</span>
                    </>
                  )}
                </div>
              </div>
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
      <LaunchFooter />
    </LaunchShell>
  );
}
