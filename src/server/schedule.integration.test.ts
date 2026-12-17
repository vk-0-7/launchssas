import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Schedule from "~/server/schedule";
import { launchWeek, WEEK_MS } from "~/lib/launch-week";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("launch weeks", () => {
  let db: typeof Db;
  let schedule: typeof Schedule;
  const run = randomUUID().slice(0, 8);
  const maker = "sc-maker-" + run;
  const fan = "sc-fan-" + run;
  // A week far from other tests' data.
  const week = launchWeek(Date.UTC(2033, 4, 11));
  const fillers = Array.from({ length: 20 }, (_, i) => `scfill${i}${run}`);
  const booked = "scbook" + run;

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    schedule = await import("~/server/schedule");
    await db.user.createMany({
      data: [maker, fan].map((id) => ({ id, email: id + "@example.com" })),
    });
    // Fill the week with free launches; one paid launch doesn't count.
    await db.catalogListing.createMany({
      data: [...fillers, "scpaid" + run].map((slug, i) => ({
        slug,
        kind: "upcoming-product",
        name: slug,
        website: `https://${slug}.example/`,
        description: "Filler",
        category: "Other",
        icon: "",
        tone: "orange",
        score: 0,
        featured: i === fillers.length,
        launchedAt: new Date(week + 3_600_000),
      })),
    });
  });

  afterAll(async () => {
    const slugs = [...fillers, "scpaid" + run, booked];
    await db?.catalogListing.deleteMany({ where: { slug: { in: slugs } } });
    await db?.productLaunch.deleteMany({ where: { id: booked } });
    await db?.user.deleteMany({ where: { id: { in: [maker, fan] } } });
    await db?.$disconnect();
  });

  it("only offers this week and the next 8, as Mondays", () => {
    const now = Date.UTC(2026, 11, 17, 12);
    const weeks = schedule.pickableWeeks(now);
    expect(weeks).toHaveLength(schedule.PICK_WEEKS + 1);
    expect(schedule.parsePickedWeek("2026-12-14", now)).toBe(weeks[0]);
    expect(schedule.parsePickedWeek("2027-02-08", now)).toBe(weeks[8]);
    expect(schedule.parsePickedWeek("2027-02-15", now)).toBeNull();
    expect(schedule.parsePickedWeek("2026-12-15", now)).toBeNull();
    expect(schedule.parsePickedWeek("2026-12-07", now)).toBeNull();
  });

  it("moves a free launch past a full week; a paid one keeps its week", async () => {
    const free = await db.$transaction((tx) =>
      schedule.bookWeek(tx, { free: true, picked: week }),
    );
    expect(free).toBe(week + WEEK_MS);
    const paid = await db.$transaction((tx) =>
      schedule.bookWeek(tx, { free: false, picked: week }),
    );
    expect(paid).toBe(week);
  });

  it("keeps a booked launch upcoming, without votes, until its week", async () => {
    const { publishWith } = await import("~/server/publish");
    const { setVote } = await import("~/server/engagement");
    await db.productLaunch.create({
      data: {
        id: booked,
        userId: maker,
        name: "Booked",
        tagline: "Later",
        website: `https://${booked}.example/`,
        details: {},
        logo: "",
        gallery: [],
        plan: "Free",
        total: 0,
        scheduledWeek: new Date(week + WEEK_MS),
      },
    });
    await db.$transaction((tx) => publishWith(tx, booked));
    expect(
      await db.catalogListing.findUniqueOrThrow({ where: { slug: booked } }),
    ).toMatchObject({
      kind: "upcoming-product",
      launchedAt: new Date(week + WEEK_MS),
    });
    expect(await schedule.isUpcoming(booked)).toBe(true);
    expect(await setVote(booked, fan, true)).toBeNull();

    await schedule.promoteDueLaunches({ force: true, now: week + WEEK_MS });
    expect(
      (await db.catalogListing.findUniqueOrThrow({ where: { slug: booked } }))
        .kind,
    ).toBe("product");
  });
});
