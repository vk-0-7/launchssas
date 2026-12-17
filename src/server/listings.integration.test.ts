import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Listings from "~/server/listings";
import { launchWeek, WEEK_MS } from "~/lib/launch-week";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("category, top and winner lists", () => {
  let db: typeof Db;
  let listings: typeof Listings;
  const run = randomUUID().slice(0, 8);
  // A week in 2001, far from any other test's launches.
  const week = launchWeek(Date.UTC(2001, 4, 16));
  const now = week + 2 * WEEK_MS;
  const at = (weekOffset: number) =>
    new Date(week + weekOffset * WEEK_MS + 3_600_000);

  const rows = [
    // [id, category, score, featured, week offset, kind, sample]
    ["a", "AI", 50, false, 0, "product", false],
    ["b", "Artificial Intelligence", 90, false, 0, "product", false],
    ["c", "Marketing", 10, true, 0, "product", false],
    ["d", "AI", 70, false, 0, "product", false],
    ["e", "AI", 999, false, 0, "hidden-product", false],
    ["f", "AI", 999, false, 0, "product", true],
    ["g", "Finance", 30, false, 1, "product", false],
    ["h", "Finance", 99, false, 2, "product", false],
  ] as const;
  const id = (key: string) => `ls${key}${run}`;

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    listings = await import("~/server/listings");
    await db.catalogListing.createMany({
      data: rows.map(
        ([key, category, score, featured, offset, kind, sample]) => ({
          slug: id(key),
          kind,
          name: key.toUpperCase() + run,
          website: `https://${id(key)}.example/`,
          description: "Tagline " + key,
          category,
          icon: "",
          tone: "",
          score,
          featured,
          sample,
          launchedAt: at(offset),
        }),
      ),
    });
  });

  afterAll(async () => {
    await db?.catalogListing.deleteMany({
      where: { slug: { in: rows.map(([key]) => id(key)) } },
    });
  });

  it("groups free-text categories under one slug, live launches only", async () => {
    const ai = (await listings.categoryRows("ai")).filter((row) =>
      row.id.endsWith(run),
    );
    expect(ai.map((row) => row.id)).toEqual([id("b"), id("d"), id("a")]);
    expect(ai.every((row) => row.category === "AI")).toBe(true);
  });

  it("takes the top 3 of each finished week, featured first", async () => {
    const weeks = await listings.weeklyWinners(3, now);
    const ours = weeks.filter(({ rows }) =>
      rows.some((row) => row.id.endsWith(run)),
    );
    // Week +2 is the current week relative to `now`, so it is not finished.
    expect(ours.map((entry) => entry.week)).toEqual([week + WEEK_MS, week]);
    expect(ours[1]!.rows.map((row) => row.id)).toEqual([
      id("c"),
      id("b"),
      id("d"),
    ]);
    expect(ours[0]!.rows.map((row) => row.id)).toEqual([id("g")]);
  });
});
