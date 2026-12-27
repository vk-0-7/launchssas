import { z } from "zod";
import { websiteURL } from "~/lib/launch";
import { refreshCatalog } from "~/server/catalog-refresh";
import { db } from "~/server/db";
import { promoteDueLaunches } from "~/server/schedule";

const DAY_MS = 86_400_000;
const hostOf = (url: string) =>
  new URL(url).hostname.toLowerCase().replace(/^www\./, "");

/** What a maker sends to set their launch deal. */
export const dealInputSchema = z.object({
  title: z.string().trim().min(3).max(80),
  code: z
    .string()
    .trim()
    .max(40)
    .regex(/^[\w-]*$/, "Use letters, numbers, - and _ in the code")
    .default(""),
  url: z.union([z.literal(""), websiteURL]).default(""),
  // A calendar day (YYYY-MM-DD); the deal runs to the end of it, UTC.
  endsOn: z
    .union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
    .default(""),
});
export type DealInput = z.infer<typeof dealInputSchema>;

export type DealResult =
  | { ok: true }
  | {
      ok: false;
      reason: "not_found" | "locked" | "bad_url" | "bad_date";
    };

/** Sets or replaces the maker's one deal for this launch. */
export async function saveDeal(
  productId: string,
  userId: string,
  input: DealInput,
  now = Date.now(),
): Promise<DealResult> {
  const launch = await db.productLaunch.findFirst({
    where: { id: productId, userId },
    select: { website: true, issue: true },
  });
  if (!launch) return { ok: false, reason: "not_found" };
  if (launch.issue) return { ok: false, reason: "locked" };
  // The deal link must stay on the product's own site.
  if (input.url && hostOf(input.url) !== hostOf(launch.website))
    return { ok: false, reason: "bad_url" };
  let endsAt: Date | null = null;
  if (input.endsOn) {
    const day = Date.parse(input.endsOn + "T00:00:00Z");
    if (
      Number.isNaN(day) ||
      new Date(day).toISOString().slice(0, 10) !== input.endsOn ||
      day + DAY_MS <= now ||
      day > now + 366 * DAY_MS
    )
      return { ok: false, reason: "bad_date" };
    endsAt = new Date(day + DAY_MS - 1);
  }
  const data = {
    title: input.title,
    code: input.code || null,
    url: input.url || null,
    endsAt,
  };
  await db.productDeal.upsert({
    where: { productId },
    create: { productId, ...data },
    update: data,
  });
  refreshCatalog();
  return { ok: true };
}

/** Removes the maker's deal. Returns false when there was none to remove. */
export async function removeDeal(productId: string, userId: string) {
  const { count } = await db.productDeal.deleteMany({
    where: { productId, product: { userId } },
  });
  if (count) refreshCatalog();
  return count > 0;
}

const running = (now: number) => ({
  OR: [{ endsAt: null }, { endsAt: { gt: new Date(now) } }],
});

/** The launch's deal while it is running, or null. */
export function activeDeal(productId: string, now = Date.now()) {
  return db.productDeal.findFirst({
    where: { productId, ...running(now) },
    select: { title: true, code: true, url: true, endsAt: true },
  });
}

/** Every running deal on a live launch, newest first. */
export async function activeDeals(now = Date.now(), take = 200) {
  await promoteDueLaunches();
  const deals = await db.productDeal.findMany({
    where: {
      ...running(now),
      product: { published: true, issue: null },
    },
    orderBy: { updatedAt: "desc" },
    take,
    select: {
      title: true,
      code: true,
      url: true,
      endsAt: true,
      product: {
        select: {
          id: true,
          name: true,
          tagline: true,
          logo: true,
          website: true,
          details: true,
        },
      },
    },
  });
  // Hidden launches stay published but leave the board; skip them too.
  const listed = new Set(
    (
      await db.catalogListing.findMany({
        where: {
          kind: "product",
          slug: { in: deals.map((deal) => deal.product.id) },
        },
        select: { slug: true },
      })
    ).map((listing) => listing.slug),
  );
  return deals.filter((deal) => listed.has(deal.product.id));
}
