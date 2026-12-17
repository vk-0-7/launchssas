import type { Metadata } from "next";
import Link from "next/link";
import { LaunchFooter } from "~/components/catalog/LaunchFooter";
import { LaunchList } from "~/components/catalog/LaunchList";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { launchWeek, WEEK_MS, weekLabel } from "~/lib/launch-week";
import { launchRows, type LaunchRow } from "~/server/listings";
import { FREE_PER_WEEK } from "~/server/schedule";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Upcoming SaaS Launches",
  description:
    "Products booked to launch on GetLaunched in the coming weeks. See what's launching next.",
  alternates: { canonical: "/upcoming" },
};

const range = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export default async function UpcomingPage() {
  const rows = await launchRows(
    { kind: "upcoming-product" },
    {
      take: 500,
      orderBy: [{ launchedAt: "asc" }, { featured: "desc" }, { name: "asc" }],
    },
  ).catch(() => [] as LaunchRow[]);
  const weeks = new Map<number, LaunchRow[]>();
  for (const row of rows) {
    const week = launchWeek(row.launchedAt!);
    weeks.set(week, [...(weeks.get(week) ?? []), row]);
  }
  return (
    <LaunchShell className="product-page">
      <article className="product list-page">
        <header className="list-head">
          <h1>Upcoming launches</h1>
          <p>
            Products booked for the coming weeks. Each week goes live at 00:00
            UTC on Monday. Free launches are limited to {FREE_PER_WEEK} a week,
            so the queue can run a few weeks ahead;{" "}
            <Link href="/dashboard/product/new">paid launches</Link> pick their
            week.
          </p>
        </header>
        {weeks.size ? (
          [...weeks].map(([week, list]) => (
            <section
              key={week}
              className="winners-week"
              aria-labelledby={`week-${week}`}
            >
              <h2 id={`week-${week}`}>
                {weekLabel(week)}
                <small>
                  {range.format(week)} –{" "}
                  {range.format(week + WEEK_MS - 86_400_000)}
                </small>
              </h2>
              <LaunchList rows={list} />
            </section>
          ))
        ) : (
          <p className="launch-list-empty">
            Nothing booked yet.{" "}
            <Link href="/dashboard/product/new">Book your launch week</Link>.
          </p>
        )}
      </article>
      <LaunchFooter />
    </LaunchShell>
  );
}
