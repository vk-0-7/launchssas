import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { FreeDirectoriesPage } from "~/components/catalog/FreeDirectoriesPage";
import {
  FREE_DIRECTORY_PLAN,
  ORDER_PLAN_IDS,
  type OrderPlan,
} from "~/config/directory-service";
import { auth } from "~/lib/auth";
import { orderSites, SITE_CONFIG, sitesForOrder } from "~/server/directory/sites";

export const metadata: Metadata = {
  title: "Submit your product to 20 directories for free",
  description:
    "A Christmas gift from GetLaunched: sign in and our agent submits your product to 20 startup directories for free. No card, no email setup.",
  alternates: { canonical: "/free-directories" },
};

export default async function FreeDirectories({
  searchParams,
}: {
  searchParams: Promise<{ submit?: string; url?: string; plan?: string }>;
}) {
  const params = await searchParams;
  const plan: OrderPlan = ORDER_PLAN_IDS.includes(params.plan as OrderPlan)
    ? (params.plan as OrderPlan)
    : "free";
  if (params.submit === "1") {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user)
      redirect(
        "/sign-in?returnTo=" +
          encodeURIComponent(
            "/free-directories?submit=1&plan=" +
              plan +
              (params.url ? "&url=" + encodeURIComponent(params.url) : ""),
          ),
      );
  }
  // The directories a free order gets right now, best first.
  const names = new Map(SITE_CONFIG.map((site) => [site.domain, site.name]));
  const freeSites = sitesForOrder(await orderSites(), 0)
    .slice(0, FREE_DIRECTORY_PLAN.directoryCount)
    .map((site) => ({
      domain: site.domain,
      name: names.get(site.domain) ?? site.domain,
    }));
  return (
    <FreeDirectoriesPage
      freeSites={freeSites}
      initialOpen={params.submit === "1"}
      initialUrl={typeof params.url === "string" ? params.url.slice(0, 500) : ""}
      initialPlan={plan}
    />
  );
}
