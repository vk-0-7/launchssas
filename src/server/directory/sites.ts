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

/** Free orders only get directories with an open form: no email needed. */
export function sitesForOrder<T extends { access: string }>(
  sites: T[],
  priceCents: number,
) {
  return priceCents === 0
    ? sites.filter((site) => site.access === "open")
    : sites;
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
