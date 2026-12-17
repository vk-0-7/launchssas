import { launchWeek, WEEK_MS } from "~/lib/launch-week";
import { db } from "~/server/db";
import { BADGE_LOGO } from "~/server/badge-logo";
import { escapeHtml } from "~/server/email-templates";

export type BadgeTheme = "light" | "dark";
export const BADGE_WIDTH = 250;
export const BADGE_HEIGHT = 54;

/**
 * Where a launch finished in its launch week (1-3), ranked like the homepage:
 * paid launches first, then upvotes. Null while the week is still running or
 * when it finished lower.
 */
export async function finalWeekRank(productId: string) {
  const listing = await db.catalogListing.findFirst({
    where: { slug: productId, kind: "product" },
    select: { launchedAt: true },
  });
  if (!listing?.launchedAt) return null;
  const week = launchWeek(listing.launchedAt);
  if (week >= launchWeek()) return null;
  const top = await db.catalogListing.findMany({
    where: {
      kind: "product",
      sample: false,
      launchedAt: { gte: new Date(week), lt: new Date(week + WEEK_MS) },
    },
    orderBy: [{ featured: "desc" }, { score: "desc" }, { name: "asc" }],
    take: 3,
    select: { slug: true },
  });
  const index = top.findIndex((row) => row.slug === productId);
  return index >= 0 ? index + 1 : null;
}

const MEDALS = ["#d99a00", "#8a94a6", "#b8703a"];

/** The "Featured on GetLaunched" badge makers embed on their own site. */
export function badgeSvg({
  score,
  rank,
  theme,
}: {
  score: number;
  rank: number | null;
  theme: BadgeTheme;
}) {
  const dark = theme === "dark";
  const bg = dark ? "#141927" : "#ffffff";
  const border = dark ? "#2b3245" : "#e9580b";
  const ink = dark ? "#ffffff" : "#141927";
  const muted = dark ? "#a3abbd" : "#6b7280";
  const accent = rank ? MEDALS[rank - 1]! : "#e9580b";
  const eyebrow = rank ? `#${rank} PRODUCT OF THE WEEK` : "FEATURED ON";
  const count = score.toLocaleString("en-US");
  const font =
    "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const label = rank
    ? `#${rank} Product of the Week on GetLaunched`
    : `Featured on GetLaunched, ${count} upvotes`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${BADGE_WIDTH}" height="${BADGE_HEIGHT}" viewBox="0 0 ${BADGE_WIDTH} ${BADGE_HEIGHT}" role="img" aria-label="${escapeHtml(label)}">
<title>${escapeHtml(label)}</title>
<rect x="1" y="1" width="${BADGE_WIDTH - 2}" height="${BADGE_HEIGHT - 2}" rx="11" fill="${bg}" stroke="${border}" stroke-width="2"/>
<image x="12" y="12" width="30" height="30" href="${BADGE_LOGO}" xlink:href="${BADGE_LOGO}"/>
<text x="52" y="23" fill="${rank ? accent : muted}" font-family="${font}" font-size="${rank ? 8.5 : 9}" font-weight="700" letter-spacing="${rank ? 0.1 : 0.6}">${escapeHtml(eyebrow)}</text>
<text x="52" y="40" fill="${ink}" font-family="${font}" font-size="17" font-weight="800" letter-spacing="-0.3">GetLaunched</text>
<line x1="${BADGE_WIDTH - 62}" y1="12" x2="${BADGE_WIDTH - 62}" y2="${BADGE_HEIGHT - 12}" stroke="${dark ? "#2b3245" : "#eef0f4"}" stroke-width="1"/>
<path d="M${BADGE_WIDTH - 31} 13 l7 9 h-14 z" fill="${accent}"/>
<text x="${BADGE_WIDTH - 31}" y="40" text-anchor="middle" fill="${ink}" font-family="${font}" font-size="${count.length > 4 ? 12 : 14}" font-weight="700">${escapeHtml(count)}</text>
</svg>`;
}
