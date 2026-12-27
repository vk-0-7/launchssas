import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "~/lib/auth";
import type { Metadata } from "next";

import { DirectoryBoard } from "~/components/catalog/DirectoryBoard";
import { loadCachedDirectories } from "~/server/catalog-cache";
import { SITE_CONFIG } from "~/server/directory/sites";

export const metadata: Metadata = {
  title: "Startup Directory Explorer",
  description:
    "Explore startup directories by category, pricing, and link type, and request a directory submission for your SaaS.",
  alternates: { canonical: "/directories" },
};

export default async function DirectoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ submit?: string; url?: string; plan?: string }>;
}) {
  const params = await searchParams;
  const plan = params.plan === "growth" ? "growth" : "starter";
  if (params.submit === "1") {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user)
      redirect(
        "/sign-in?returnTo=" +
          encodeURIComponent(
            "/directories?submit=1&plan=" +
              plan +
              (params.url ? "&url=" + encodeURIComponent(params.url) : ""),
          ),
      );
  }
  const listings = await loadCachedDirectories();
  return (
    <DirectoryBoard
      listings={listings}
      initialOpen={params.submit === "1"}
      initialUrl={
        typeof params.url === "string" ? params.url.slice(0, 500) : ""
      }
      initialPlan={plan}
      submissionSites={SITE_CONFIG.filter((site) => site.mode !== "off").map(
        (site) => [site.name, site.domain, site.access === "account"],
      )}
    />
  );
}
