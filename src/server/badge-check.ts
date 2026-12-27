import { load } from "cheerio";
import { siteConfig } from "~/config/site";
import { refreshCatalog } from "~/server/catalog-refresh";
import { db } from "~/server/db";
import { readPublicResource } from "~/server/product-resource";

const DAY_MS = 86_400_000;
/** Verified badges are looked for again this often. */
export const RECHECK_MS = 7 * DAY_MS;

/**
 * True when the page links to this launch on GetLaunched: an <a> pointing at
 * /products/<id> on our site (the badge snippet's link). A link marked
 * nofollow doesn't count; the exchange is a followed link both ways.
 */
export function pageLinksToLaunch(
  html: string,
  pageUrl: string,
  productId: string,
  siteUrl = siteConfig.url,
) {
  const site = new URL(siteUrl).host.replace(/^www\./, "");
  const $ = load(html);
  return $("a[href]")
    .toArray()
    .some((element) => {
      const link = $(element);
      if (/\bnofollow\b/i.test(link.attr("rel") ?? "")) return false;
      let url: URL;
      try {
        url = new URL(link.attr("href")!, pageUrl);
      } catch {
        return false;
      }
      return (
        url.host.replace(/^www\./, "") === site &&
        url.pathname.replace(/\/+$/, "") === `/products/${productId}`
      );
    });
}

/** Looks for the badge on the launch's website. Throws when it can't be read. */
async function siteHasBadge(website: string, productId: string) {
  const page = await readPublicResource(website, {
    accept: "text/html",
    maxBytes: 2_000_000,
    timeoutMs: 15_000,
  });
  return pageLinksToLaunch(page.bytes.toString("utf8"), page.url, productId);
}

export type VerifyResult =
  | { ok: true; found: boolean }
  | { ok: false; reason: "not_found" | "unreachable" };

/** The maker asks us to check their site for the badge now. */
export async function verifyBadge(
  productId: string,
  userId: string,
): Promise<VerifyResult> {
  const launch = await db.productLaunch.findFirst({
    where: { id: productId, userId, published: true },
    select: { website: true, badgeVerifiedAt: true },
  });
  if (!launch) return { ok: false, reason: "not_found" };
  let found: boolean;
  try {
    found = await siteHasBadge(launch.website, productId);
  } catch {
    return { ok: false, reason: "unreachable" };
  }
  const now = new Date();
  await db.productLaunch.update({
    where: { id: productId },
    data: {
      badgeCheckedAt: now,
      badgeVerifiedAt: found ? (launch.badgeVerifiedAt ?? now) : null,
    },
  });
  refreshCatalog();
  return { ok: true, found };
}

/**
 * Weekly re-check of verified badges, oldest check first. A badge that is
 * gone loses the dofollow link; a site that can't be read keeps it and is
 * tried again the next day.
 */
export async function recheckBadges(limit = 20, now = Date.now()) {
  const due = await db.productLaunch.findMany({
    where: {
      published: true,
      badgeVerifiedAt: { not: null },
      OR: [
        { badgeCheckedAt: null },
        { badgeCheckedAt: { lt: new Date(now - RECHECK_MS) } },
      ],
    },
    orderBy: { badgeCheckedAt: "asc" },
    take: limit,
    select: { id: true, website: true },
  });
  // In parallel: each fetch can take up to 15s and the cron has a minute.
  const results = await Promise.all(
    due.map(async (launch) => {
      let found: boolean | null;
      try {
        found = await siteHasBadge(launch.website, launch.id);
      } catch {
        found = null;
      }
      await db.productLaunch.update({
        where: { id: launch.id },
        data:
          found === null
            ? { badgeCheckedAt: new Date(now - RECHECK_MS + DAY_MS) }
            : {
                badgeCheckedAt: new Date(now),
                ...(found ? {} : { badgeVerifiedAt: null }),
              },
      });
      return found;
    }),
  );
  const removed = results.filter((found) => found === false).length;
  if (removed) refreshCatalog();
  return { checked: due.length, removed };
}

/** The rel for a launch's website link: paid, or free with a live badge, is followed. */
export function websiteRel(launch: {
  plan: string;
  badgeVerifiedAt: Date | null;
}) {
  return launch.plan !== "Free" || launch.badgeVerifiedAt
    ? "noopener"
    : "nofollow noopener";
}
