import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Compare from "~/server/compare";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("compare and alternatives", () => {
  let db: typeof Db;
  let compare: typeof Compare;
  const run = randomUUID().slice(0, 8);
  const maker = "cmp-maker-" + run;
  // A category no other test uses, so the ranking is ours alone.
  const category = "Health & fitness";
  const ids = ["a", "b", "c", "hidden"].map((x) => `cmp${x}${run}`);
  const [a, b, c, hidden] = ids as [string, string, string, string];

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    compare = await import("~/server/compare");
    await db.catalogListing.deleteMany({ where: { category } });
    await db.user.create({
      data: { id: maker, email: maker + "@example.com", name: maker },
    });
    for (const [i, id] of ids.entries()) {
      await db.productLaunch.create({
        data: {
          id,
          userId: maker,
          name: "Product " + id,
          tagline: "Tagline " + id,
          website: `https://${id}.example/`,
          details: {
            pricing: i === 0 ? "Freemium" : "Paid",
            price: i === 0 ? "$8/month" : "",
            platforms: ["Web"],
          },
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
          kind: id === hidden ? "hidden-product" : "product",
          name: "Product " + id,
          website: `https://${id}.example/`,
          description: "Tagline " + id,
          category,
          icon: "",
          tone: "orange",
          score: 10 * (i + 1),
          // Long ago, so this week's rankings in other tests aren't affected.
          launchedAt: new Date("2020-01-06T00:00:00Z"),
        },
      });
    }
    await db.productReview.create({
      data: { productId: a, userId: maker, rating: 4, body: "x".repeat(30) },
    });
  });

  afterAll(async () => {
    await db?.catalogListing.deleteMany({ where: { slug: { in: ids } } });
    await db?.productLaunch.deleteMany({ where: { id: { in: ids } } });
    await db?.user.deleteMany({ where: { id: maker } });
    await db?.$disconnect();
  });

  it("keeps the asked order and leaves out hidden or unknown launches", async () => {
    const facts = await compare.productFacts([b, hidden, "nope", a]);
    expect(facts.map((f) => f.id)).toEqual([b, a]);
    expect(facts[1]).toMatchObject({
      pricing: "Freemium",
      price: "$8/month",
      rating: { average: 4, count: 1 },
    });
    expect(facts[0]!.rating).toBeNull();
  });

  it("lists the other launches in the category, most upvoted first", async () => {
    const found = await compare.alternativesFor(a);
    expect(found?.alternatives.map((f) => f.id)).toEqual([c, b]);
    expect(await compare.alternativesFor(hidden)).toBeNull();
  });

  it("gives one compare URL per pair", () => {
    expect(compare.comparePath(b, a)).toBe(compare.comparePath(a, b));
  });
});
