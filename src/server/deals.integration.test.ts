import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Deals from "~/server/deals";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("launch deals", () => {
  let db: typeof Db;
  let deals: typeof Deals;
  const run = randomUUID().slice(0, 8);
  const maker = "dl-maker-" + run;
  const other = "dl-other-" + run;
  const live = "dllive" + run;
  const hidden = "dlhide" + run;
  const now = Date.UTC(2027, 0, 10, 12);

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    deals = await import("~/server/deals");
    await db.user.createMany({
      data: [maker, other].map((id) => ({ id, email: id + "@example.com" })),
    });
    for (const id of [live, hidden]) {
      await db.productLaunch.create({
        data: {
          id,
          userId: maker,
          name: id,
          tagline: "Deals",
          website: `https://www.${id}.example/`,
          details: {},
          logo: "",
          gallery: [],
          plan: "Free",
          total: 0,
          published: true,
        },
      });
      await db.catalogListing.create({
        data: {
          slug: id,
          kind: id === live ? "product" : "hidden-product",
          name: id,
          website: `https://www.${id}.example/`,
          description: "Deals",
          category: "Other",
          icon: "",
          tone: "orange",
          score: 0,
        },
      });
    }
  });

  afterAll(async () => {
    await db?.productLaunch.deleteMany({
      where: { id: { in: [live, hidden] } },
    });
    await db?.catalogListing.deleteMany({
      where: { slug: { in: [live, hidden] } },
    });
    await db?.user.deleteMany({ where: { id: { in: [maker, other] } } });
    await db?.$disconnect();
  });

  const input = (patch: Partial<Deals.DealInput> = {}) =>
    deals.dealInputSchema.parse({
      title: "30% off",
      code: "LAUNCH30",
      ...patch,
    });

  it("lets only the maker set a deal, on their own site, ending soon enough", async () => {
    expect(await deals.saveDeal(live, other, input(), now)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(
      await deals.saveDeal(
        live,
        maker,
        input({ url: "https://elsewhere.example/" }),
        now,
      ),
    ).toEqual({ ok: false, reason: "bad_url" });
    for (const endsOn of ["2027-01-09", "2028-06-01", "2027-02-30"])
      expect(await deals.saveDeal(live, maker, input({ endsOn }), now)).toEqual(
        { ok: false, reason: "bad_date" },
      );
    expect(
      await deals.saveDeal(
        live,
        maker,
        input({ url: `https://${live}.example/pricing`, endsOn: "2027-01-10" }),
        now,
      ),
    ).toEqual({ ok: true });
    const saved = await deals.activeDeal(live, now);
    expect(saved).toMatchObject({ title: "30% off", code: "LAUNCH30" });
    expect(saved!.endsAt!.toISOString()).toBe("2027-01-10T23:59:59.999Z");
    // The day after it ends, it's gone from the page and the list.
    expect(await deals.activeDeal(live, now + 86_400_000)).toBeNull();
  });

  it("lists running deals on listed launches only", async () => {
    await deals.saveDeal(hidden, maker, input(), now);
    const ids = (await deals.activeDeals(now)).map((deal) => deal.product.id);
    expect(ids).toContain(live);
    expect(ids).not.toContain(hidden);
  });

  it("lets only the maker end a deal", async () => {
    expect(await deals.removeDeal(live, other)).toBe(false);
    expect(await deals.removeDeal(live, maker)).toBe(true);
    expect(await deals.activeDeal(live, now)).toBeNull();
  });

  it("rejects codes with spaces or symbols", () => {
    expect(
      deals.dealInputSchema.safeParse({ title: "Deal", code: "50 OFF!" })
        .success,
    ).toBe(false);
  });
});
