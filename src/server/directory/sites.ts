import { FREE_DIRECTORIES } from "~/config/free-directories";
import sites from "~/config/submission-sites.json";
import { db } from "~/server/db";

export type SiteConfig = {
  domain: string;
  name: string;
  access: "open" | "account";
  mode: "auto" | "manual" | "off";
  reason?: string;
};

export const SITE_CONFIG = sites as SiteConfig[];

/**
 * Copies the bundled site list into the database. New sites are added and
 * names/access refreshed; a mode an admin changed is left alone.
 */
export async function syncSubmissionSites() {
  const existing = new Map(
    (
      await db.submissionSite.findMany({
        select: {
          domain: true,
          name: true,
          access: true,
          mode: true,
          reason: true,
          modeOverride: true,
        },
      })
    ).map((site) => [site.domain, site]),
  );
  let changed = 0;
  for (const site of SITE_CONFIG) {
    const row = existing.get(site.domain);
    const reason = site.reason ?? null;
    if (!row) {
      await db.submissionSite.create({
        data: { ...site, reason },
      });
      changed++;
    } else if (
      row.name !== site.name ||
      row.access !== site.access ||
      (!row.modeOverride && (row.mode !== site.mode || row.reason !== reason))
    ) {
      await db.submissionSite.update({
        where: { domain: site.domain },
        data: {
          name: site.name,
          access: site.access,
          ...(row.modeOverride ? {} : { mode: site.mode, reason }),
        },
      });
      changed++;
    }
  }
  return changed;
}

const PRIORITY = new Map(
  SITE_CONFIG.map((site, index) => [site.domain, index]),
);

/**
 * Sites an order is submitted to, best first: those the agent handles on its
 * own, in the bundled list's order (directories that accepted a product
 * before, open forms ahead of ones needing an account). The list learns:
 * a directory that has failed more often than it worked goes to the back,
 * so new orders get the ones that work.
 */
export async function orderSites() {
  if (!(await db.submissionSite.count())) await syncSubmissionSites();
  const rows = await db.submissionSite.findMany({
    where: { mode: "auto" },
    select: {
      domain: true,
      access: true,
      mode: true,
      reason: true,
      successes: true,
      failures: true,
    },
    orderBy: { domain: "asc" },
  });
  const rank = (domain: string) => PRIORITY.get(domain) ?? SITE_CONFIG.length;
  const behind = (site: (typeof rows)[number]) =>
    Math.max(0, site.failures - site.successes);
  return rows.sort(
    (a, b) => behind(a) - behind(b) || rank(a.domain) - rank(b.domain),
  );
}

const FREE_RANK = new Map(
  FREE_DIRECTORIES.map((domain, index) => [domain, index]),
);

/**
 * Free orders only get directories with an open form: no email needed. The
 * hand-picked quick ones (FREE_DIRECTORIES) come first, in their order,
 * unless one has started failing more often than it works; then the other
 * open forms, as ranked.
 */
export function sitesForOrder<
  T extends {
    access: string;
    domain?: string;
    successes?: number;
    failures?: number;
  },
>(sites: T[], priceCents: number) {
  if (priceCents !== 0) return sites;
  const rank = (site: T) => {
    const index = site.domain ? FREE_RANK.get(site.domain) : undefined;
    const failing = (site.failures ?? 0) > (site.successes ?? 0);
    return index === undefined || failing ? Infinity : index;
  };
  return sites
    .filter((site) => site.access === "open")
    .map((site, order) => ({ site, order, rank: rank(site) }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(({ site }) => site);
}

/** Same count as orderSites, from the bundled list (for the sales page). */
export const DIRECTORY_COUNT = SITE_CONFIG.filter(
  (site) => site.mode !== "off",
).length;

/** The URL to submit, tagged so customers see directory traffic. */
export function trackedUrl(website: string, domain: string) {
  const url = new URL(website);
  url.searchParams.set("utm_source", domain.replace(/\./g, "-"));
  url.searchParams.set("utm_medium", "directory");
  url.searchParams.set("utm_campaign", "launch");
  return url.href;
}
