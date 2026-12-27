import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, ExternalLink } from "lucide-react";
import { RiArrowRightLine } from "react-icons/ri";
import { ListingIcon } from "~/components/catalog/CatalogFrame";
import { LaunchFooter } from "~/components/catalog/LaunchFooter";
import { LaunchHeader } from "~/components/catalog/LaunchHeader";
import { DIRECTORY_PLANS } from "~/config/directory-service";
import {
  availableLists,
  DIRECTORY_LISTS,
  directoryList,
  listDirectories,
} from "~/config/directory-lists";
import { loadCachedDirectories } from "~/server/catalog-cache";
import "~/styles/launches.css";
import "~/styles/directories.css";

export const revalidate = 3600;

export function generateStaticParams() {
  return DIRECTORY_LISTS.map((list) => ({ list: list.slug }));
}

type Params = { params: Promise<{ list: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const list = directoryList((await params).list);
  if (!list) return {};
  const url = `/directories/${list.slug}`;
  return {
    title: list.title,
    description: list.description,
    alternates: { canonical: url },
    openGraph: { url, title: list.title, description: list.description },
  };
}

const { growth } = DIRECTORY_PLANS;

export default async function DirectoryListPage({ params }: Params) {
  const list = directoryList((await params).list);
  if (!list) notFound();
  const catalog = await loadCachedDirectories();
  const lists = availableLists(catalog);
  if (!lists.includes(list)) notFound();
  const rows = listDirectories(list, catalog);
  const structured = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: list.title,
    numberOfItems: rows.length,
    itemListElement: rows.map((row, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: row.name,
      url: row.website,
    })),
  };

  return (
    <main className="launch-page directory-page">
      <section className="weekly-feed">
        <LaunchHeader />
        <section
          className="directory-catalog directory-list-page"
          aria-labelledby="list-title"
        >
          <nav className="directory-crumbs" aria-label="Breadcrumb">
            <Link href="/directories">Directories</Link> / {list.label}
          </nav>
          <div className="directory-heading">
            <div>
              <h1 id="list-title">{list.title}</h1>
              <p>
                {list.intro} {rows.length} directories, checked December 2026.
              </p>
            </div>
          </div>

          <nav className="directory-categories" aria-label="Other lists">
            {lists.map((item) =>
              item === list ? (
                <span key={item.slug} aria-current="page">
                  {item.label}
                </span>
              ) : (
                <Link key={item.slug} href={`/directories/${item.slug}`}>
                  {item.label}
                </Link>
              ),
            )}
          </nav>

          <div className="directory-panel">
            <table className="directory-table">
              <thead>
                <tr>
                  <th scope="col">Directory</th>
                  <th scope="col">Pricing</th>
                  <th scope="col">Link type</th>
                  <th scope="col">
                    <abbr title="Domain Rating by Ahrefs, from 0 to 100">
                      DR
                    </abbr>
                  </th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.slug}>
                    <td className="directory-cell-name">
                      <div>
                        <span className="directory-rank">{i + 1}</span>
                        <ListingIcon listing={row} />
                        <div>
                          <h2>
                            <a
                              href={row.website}
                              target="_blank"
                              rel="nofollow noopener noreferrer"
                            >
                              {row.name}{" "}
                              <ExternalLink size={13} aria-hidden="true" />
                            </a>
                            <span>{row.category}</span>
                          </h2>
                          <p>{row.description}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="directory-tag" data-kind={row.pricing}>
                        {row.pricing ?? "Not listed"}
                      </span>
                    </td>
                    <td>
                      <span className="directory-tag" data-kind={row.linkType}>
                        {row.linkType ?? "Not confirmed"}
                      </span>
                    </td>
                    <td>
                      <span className="directory-rating">
                        {row.score}
                        <i aria-hidden="true">
                          <i
                            style={{
                              width: `${Math.max(0, Math.min(100, row.score))}%`,
                            }}
                          />
                        </i>
                      </span>
                    </td>
                    <td className="directory-cell-action">
                      <Link
                        href="/directories?submit=1&plan=growth"
                        aria-label={`Have us submit you to ${row.name}`}
                      >
                        Submit <ArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="directory-note">
            DR is Domain Rating by Ahrefs. Conditional links are followed only
            with a paid plan, a badge, verification or a top ranking.
            Directories can change their terms, so check before you pay for
            anything.
          </p>

          <aside className="directory-list-cta">
            <div>
              <h2>Skip the forms</h2>
              <p>
                We submit your product to {growth.directoryCount} directories
                for one payment of ${growth.price}, sign-ups and email
                confirmations included, and show you every result.
              </p>
            </div>
            <Link href="/directories#plans">
              See how it works <RiArrowRightLine aria-hidden="true" />
            </Link>
          </aside>
        </section>
        <LaunchFooter />
      </section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structured).replace(/</g, "\\u003c"),
        }}
      />
    </main>
  );
}
