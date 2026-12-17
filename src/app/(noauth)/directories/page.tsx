import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "~/lib/auth";
import type { Metadata } from "next";

import { DirectoryBoard } from "~/components/catalog/DirectoryBoard";
import { loadCatalog } from "~/server/catalog";
import { DIRECTORY_COUNT } from "~/server/directory/sites";

export const metadata: Metadata = {
  title: "Startup Directory Explorer",
  description:
    "Explore startup directories by category, pricing, and link type, and request a directory submission for your SaaS.",
  alternates: { canonical: "/directories" },
};

export default async function DirectoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ submit?: string; url?: string }>;
}) {
  const params = await searchParams;
  if (params.submit === "1") {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user)
      redirect(
        "/sign-in?returnTo=" +
          encodeURIComponent(
            "/directories?submit=1" +
              (params.url ? "&url=" + encodeURIComponent(params.url) : ""),
          ),
      );
  }
  const listings = await loadCatalog("directory");
  return (
    <DirectoryBoard
      listings={listings}
      initialOpen={params.submit === "1"}
      initialUrl={
        typeof params.url === "string" ? params.url.slice(0, 500) : ""
      }
      directoryCount={DIRECTORY_COUNT}
    />
  );
}
