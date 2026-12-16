import { launchWeek, WEEK_MS } from "~/lib/launch-week";
import type { Metadata } from "next";

import { ProductBoard } from "~/components/catalog/ProductBoard";
import { loadCatalog } from "~/server/catalog";

export const metadata: Metadata = {
  title: "Discover and Launch SaaS Products",
  description:
    "Discover independent software launches, explore startup directories, and find the best places to list your SaaS.",
  alternates: { canonical: "/" },
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; week?: string; q?: string }>;
}) {
  const { view, week, q } = await searchParams;
  const latestWeek = launchWeek();
  const requested =
    typeof week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(week)
      ? launchWeek(week)
      : week === "50"
        ? latestWeek - WEEK_MS
        : latestWeek;
  const initial = {
    latestWeek,
    catalog: view === "products",
    week:
      Number.isFinite(requested) && requested <= latestWeek
        ? requested
        : latestWeek,
    query: typeof q === "string" ? q : "",
  };
  const listings = await loadCatalog("product");

  return (
    <ProductBoard
      key={JSON.stringify(initial)}
      initial={initial}
      listings={listings}
    />
  );
}
