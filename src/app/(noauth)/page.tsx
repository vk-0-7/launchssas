import {
  FIRST_WEEK,
  FUTURE_WEEKS,
  launchWeek,
  WEEK_MS,
} from "~/lib/launch-week";
import type { Metadata } from "next";

import { ProductBoard } from "~/components/catalog/ProductBoard";
import { loadCachedProducts, loadCachedUpcoming } from "~/server/catalog-cache";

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
  const lastWeek = latestWeek + FUTURE_WEEKS * WEEK_MS;
  const requested =
    typeof week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(week)
      ? launchWeek(week)
      : latestWeek;
  const initial = {
    latestWeek,
    catalog: view === "products",
    week:
      requested >= FIRST_WEEK && requested <= lastWeek ? requested : latestWeek,
    query: typeof q === "string" ? q : "",
  };
  // Cached for everyone (see catalog-cache). Loading products promotes launches
  // whose week has started before upcoming ones are read.
  const listings = await loadCachedProducts();
  const upcoming = await loadCachedUpcoming(lastWeek + WEEK_MS);

  return (
    <ProductBoard
      key={JSON.stringify(initial)}
      initial={initial}
      listings={listings}
      upcoming={upcoming}
    />
  );
}
