import type { Metadata } from "next";
import Link from "next/link";
import { LaunchFooter } from "~/components/catalog/LaunchFooter";
import { LaunchList } from "~/components/catalog/LaunchList";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { launchRows } from "~/server/listings";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Top 100 SaaS Products of All Time",
  description:
    "The 100 most upvoted SaaS and startup products ever launched on GetLaunched.",
  alternates: { canonical: "/top" },
};

export default async function TopPage() {
  const rows = await launchRows(
    {},
    { take: 100, orderBy: [{ score: "desc" }, { launchedAt: "desc" }] },
  ).catch(() => []);
  return (
    <LaunchShell className="product-page">
      <article className="product list-page">
        <header className="list-head">
          <h1>Top 100 of all time</h1>
          <p>
            The most upvoted products ever launched on GetLaunched. Updated every
            hour. See each week’s winners in the{" "}
            <Link href="/winners">Hall of Fame</Link>.
          </p>
        </header>
        <LaunchList rows={rows} ranked />
      </article>
      <LaunchFooter />
    </LaunchShell>
  );
}
