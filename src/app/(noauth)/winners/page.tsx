import type { Metadata } from "next";
import Link from "next/link";
import { LaunchFooter } from "~/components/catalog/LaunchFooter";
import { LaunchList } from "~/components/catalog/LaunchList";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { weekLabel } from "~/lib/launch-week";
import { weeklyWinners } from "~/server/listings";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Hall of Fame: Weekly Winners",
  description:
    "The top 3 products of every launch week on GetLaunched, from the latest week back.",
  alternates: { canonical: "/winners" },
};

const range = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export default async function WinnersPage() {
  const weeks = await weeklyWinners().catch(() => []);
  return (
    <LaunchShell className="product-page">
      <article className="product list-page">
        <header className="list-head">
          <h1>Hall of Fame</h1>
          <p>
            The top 3 of every finished launch week. Looking for the all-time
            ranking? See the <Link href="/top">Top 100</Link>.
          </p>
        </header>
        {weeks.length ? (
          weeks.map(({ week, rows }) => (
            <section
              key={week}
              className="winners-week"
              aria-labelledby={`week-${week}`}
            >
              <h2 id={`week-${week}`}>
                <Link
                  href={"/?week=" + new Date(week).toISOString().slice(0, 10)}
                >
                  {weekLabel(week)}
                </Link>{" "}
                <small>
                  {range.format(week)} – {range.format(week + 6 * 86_400_000)}
                </small>
              </h2>
              <LaunchList rows={rows} ranked />
            </section>
          ))
        ) : (
          <p className="launch-list-empty">
            The first winners appear when this launch week ends.
          </p>
        )}
      </article>
      <LaunchFooter />
    </LaunchShell>
  );
}
