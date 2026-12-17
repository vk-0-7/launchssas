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
 * Sites an order is submitted to, best first: everything that isn't switched
 * off, in the bundled list's order. That list starts with directories that
 * have accepted a product before, open forms ahead of ones needing an account.
 */
export async function orderSites() {
  if (!(await db.submissionSite.count())) await syncSubmissionSites();
  const rows = await db.submissionSite.findMany({
    where: { mode: { not: "off" } },
    select: { domain: true, mode: true, reason: true },
    orderBy: { domain: "asc" },
  });
  const rank = (domain: string) => PRIORITY.get(domain) ?? SITE_CONFIG.length;
  return rows.sort((a, b) => rank(a.domain) - rank(b.domain));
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
