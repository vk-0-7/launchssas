import type { CatalogListing } from "@prisma/client";

/** A public, indexable slice of the directory catalog. */
export type DirectoryList = {
  slug: string;
  /** Short name for links between lists. */
  label: string;
  title: string;
  description: string;
  intro: string;
  match: (listing: CatalogListing) => boolean;
};

/** Type pages with fewer directories than this aren't worth a page. */
export const MIN_LIST_SIZE = 5;
/** The ranking page stops here. */
export const TOP_LIMIT = 100;

const byType = (
  slug: string,
  category: string,
  label: string,
  intro: string,
): DirectoryList => ({
  slug,
  label,
  title: `Best ${label.toLowerCase()} to submit your startup to`,
  description: `${label} ranked by Domain Rating, with pricing and link type for each. ${intro}`,
  intro,
  match: (listing) => listing.category === category,
});

export const DIRECTORY_LISTS: DirectoryList[] = [
  {
    slug: "top",
    label: "Top directories by DR",
    title: "Startup directories ranked by Domain Rating",
    description:
      "The highest-authority startup and SaaS directories, ranked by Ahrefs Domain Rating, with pricing and link type for each.",
    intro:
      "Every directory in our catalog, ranked by Ahrefs Domain Rating. A higher rating usually means a listing carries more weight with Google.",
    match: () => true,
  },
  {
    slug: "free",
    label: "Free directories",
    title: "Free startup directories to submit your SaaS to",
    description:
      "Startup and SaaS directories you can submit to for free, ranked by Domain Rating. Some also sell paid upgrades.",
    intro:
      "Directories with a free way in. Many also sell faster review or a featured spot; the free option is enough to get listed.",
    match: (listing) => !!listing.pricing?.startsWith("Free"),
  },
  {
    slug: "dofollow",
    label: "Dofollow directories",
    title: "Dofollow startup directories for backlinks",
    description:
      "Startup directories that give a followed (dofollow) link to your website, ranked by Domain Rating.",
    intro:
      "Directories whose listings link to you with a followed link, the kind that passes authority to your site. Directories marked Conditional in the full catalog only follow links on a paid plan, with a badge, or for top-ranked launches.",
    match: (listing) => listing.linkType === "Dofollow",
  },
  byType(
    "launch-platforms",
    "Launch Platform",
    "Launch platforms",
    "Sites where products launch on a daily or weekly board and visitors upvote them.",
  ),
  byType(
    "saas-directories",
    "SaaS Directory",
    "SaaS directories",
    "Software directories and alternative sites where buyers look for tools.",
  ),
  byType(
    "ai-directories",
    "AI Directory",
    "AI directories",
    "Directories of AI tools, where people search by the task they want done.",
  ),
  byType(
    "review-sites",
    "Review Site",
    "Review sites",
    "Software review sites where customers leave ratings and compare products.",
  ),
];

export function directoryList(slug: string) {
  return DIRECTORY_LISTS.find((list) => list.slug === slug) ?? null;
}

/** The directories on a list, highest Domain Rating first. */
export function listDirectories(list: DirectoryList, all: CatalogListing[]) {
  const rows = all
    .filter((listing) => listing.kind === "directory" && list.match(listing))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return list.slug === "top" ? rows.slice(0, TOP_LIMIT) : rows;
}

/** Lists with enough directories to show, given the catalog. */
export function availableLists(all: CatalogListing[]) {
  return DIRECTORY_LISTS.filter(
    (list) => listDirectories(list, all).length >= MIN_LIST_SIZE,
  );
}
