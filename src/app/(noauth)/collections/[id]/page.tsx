import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { LaunchFooter } from "~/components/catalog/LaunchFooter";
import { LaunchList } from "~/components/catalog/LaunchList";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { auth } from "~/lib/auth";
import { displayName } from "~/lib/display-name";
import { loadCollection } from "~/server/collections";
import { toRow } from "~/server/listings";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const dynamic = "force-dynamic";

const viewer = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id;
});
const load = cache(async (id: string) => loadCollection(id, await viewer()));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const list = await load((await params).id);
  if (!list?.public) return { robots: { index: false, follow: false } };
  const by = displayName(list.user.name, "a maker");
  return {
    title: `${list.name}, a list by ${by}`,
    description:
      list.description ||
      `${list.rows.length} SaaS products collected by ${by} on GetLaunched.`,
    alternates: { canonical: `/collections/${list.id}` },
  };
}

export default async function CollectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const list = await load((await params).id);
  if (!list) notFound();
  const mine = list.userId === (await viewer());
  return (
    <LaunchShell className="product-page">
      <article className="product list-page">
        <header className="list-head">
          <p className="list-crumbs">
            {list.public ? "Public list" : "Private list, only you can see it"}
            {mine && (
              <>
                {" · "}
                <Link href="/dashboard/collections">Manage your lists</Link>
              </>
            )}
          </p>
          <h1>{list.name}</h1>
          <p>
            {list.description ? list.description + " " : ""}
            {list.rows.length} product{list.rows.length === 1 ? "" : "s"} · by{" "}
            {displayName(list.user.name, "a maker")}
          </p>
        </header>
        <LaunchList
          rows={list.rows.map(toRow)}
          empty={
            mine
              ? "Nothing here yet. Use Save on any product page to add it."
              : "This list is empty."
          }
        />
      </article>
      <LaunchFooter />
    </LaunchShell>
  );
}
