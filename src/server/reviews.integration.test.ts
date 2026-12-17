import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Reviews from "~/server/reviews";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("reviews", () => {
  let db: typeof Db;
  let reviews: typeof Reviews;
  const run = randomUUID().slice(0, 8);
  const maker = "rv-maker-" + run;
  const fans = [0, 1, 2].map((i) => `rv-fan${i}-${run}`);
  const live = "rvlive" + run;
  const later = "rvlater" + run;
  const text = "Used it for a month, it saved me hours every week.";

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    reviews = await import("~/server/reviews");
    await db.user.createMany({
      data: [maker, ...fans].map((id) => ({ id, email: id + "@example.com" })),
    });
    for (const id of [live, later]) {
      await db.productLaunch.create({
        data: {
          id,
          userId: maker,
          name: id,
          tagline: "Reviews",
          website: `https://${id}.example/`,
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
          kind: id === live ? "product" : "upcoming-product",
          name: id,
          website: `https://${id}.example/`,
          description: "Reviews",
          category: "Other",
          icon: "",
          tone: "orange",
          score: 0,
          launchedAt: new Date(
            id === live ? Date.now() : Date.now() + 7 * 86_400_000,
          ),
        },
      });
    }
  });

  afterAll(async () => {
    await db?.productLaunch.deleteMany({
      where: { id: { in: [live, later] } },
    });
    await db?.catalogListing.deleteMany({
      where: { slug: { in: [live, later] } },
    });
    await db?.user.deleteMany({ where: { id: { in: [maker, ...fans] } } });
    await db?.$disconnect();
  });

  it("takes one review per person, not from the maker or before launch", async () => {
    expect(
      await reviews.saveReview(live, maker, { rating: 5, body: text }),
    ).toEqual({ ok: false, reason: "own_launch" });
    expect(
      await reviews.saveReview(later, fans[0]!, { rating: 5, body: text }),
    ).toEqual({ ok: false, reason: "not_open" });
    for (const [i, rating] of [5, 4, 2].entries())
      expect(
        await reviews.saveReview(live, fans[i]!, { rating, body: text }),
      ).toEqual({ ok: true });
    // Editing replaces the review and doesn't notify twice.
    await reviews.saveReview(live, fans[2]!, { rating: 3, body: text });
    const summary = await reviews.productReviews(live);
    expect(summary).toMatchObject({
      count: 3,
      average: 4,
      counts: [0, 0, 1, 1, 1],
    });
    expect(
      summary.reviews.find((r) => r.user.id === fans[2])!.editedAt,
    ).not.toBeNull();
    expect(
      await db.notification.count({
        where: { productId: live, type: "review" },
      }),
    ).toBe(3);
  });

  it("lets only the maker answer, and only the author or an admin delete", async () => {
    const [first] = (await reviews.productReviews(live)).reviews;
    expect(await reviews.replyToReview(live, first!.id, fans[1]!, "Hi")).toBe(
      false,
    );
    expect(await reviews.replyToReview(live, first!.id, maker, "Thanks!")).toBe(
      true,
    );
    const author = first!.user.id;
    const other = fans.find((f) => f !== author)!;
    expect(await reviews.deleteReview(live, first!.id, other)).toBe(false);
    expect(await reviews.deleteReview(live, first!.id, maker)).toBe(false);
    expect(
      await reviews.deleteReview(live, first!.id, maker, { asAdmin: true }),
    ).toBe(true);
    expect((await reviews.productReviews(live)).count).toBe(2);
  });

  it("checks rating and length", () => {
    expect(
      reviews.reviewInput.safeParse({ rating: 6, body: text }).success,
    ).toBe(false);
    expect(
      reviews.reviewInput.safeParse({ rating: 4, body: "Too short" }).success,
    ).toBe(false);
  });
});
