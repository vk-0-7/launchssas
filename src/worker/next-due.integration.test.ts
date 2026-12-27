import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Queue from "./queue";

const database = process.env.LAUNCH_TEST_DATABASE;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * How long the idle worker may sleep: until the next retry or listing check,
 * and no sooner. Runs far in the future so other test files' tasks in the
 * shared database don't count.
 */
describe.skipIf(!database)("when the idle worker next has work", () => {
  let db: typeof Db;
  let queue: typeof Queue;
  const run = randomUUID().slice(0, 8);
  const user = `due-${run}`;
  // Three hours into a 6-hour round of checks, on a random day.
  const T = new Date(
    Date.UTC(2200, 0, 1) + Math.floor(Math.random() * 1000) * 24 * HOUR + 3 * HOUR,
  );
  const at = (ms: number) => new Date(T.getTime() + ms);
  let retry = "";
  let laterCheck = "";

  async function order(status: string) {
    return db.directoryOrder.create({
      data: {
        userId: user,
        website: `https://${user}.example`,
        name: "Due",
        tagline: "Testing",
        description: "Testing",
        category: "SaaS",
        logo: "data:image/webp;base64,AAAA",
        details: {},
        status,
        priceCents: 4900,
      },
    });
  }

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    queue = await import("./queue");
    await db.user.create({
      data: { id: user, email: `${user}@example.com`, name: user },
    });
    const paid = await order("paid");
    const unpaid = await order("pending_payment");
    retry = (
      await db.directoryTask.create({
        data: {
          orderId: paid.id,
          siteDomain: `retry-${run}.example`,
          runAfter: at(40 * MINUTE),
        },
      })
    ).id;
    // Not paid: never runs, so it doesn't count.
    await db.directoryTask.create({
      data: {
        orderId: unpaid.id,
        siteDomain: `unpaid-${run}.example`,
        runAfter: at(10 * MINUTE),
      },
    });
    laterCheck = (
      await db.directoryTask.create({
        data: {
          orderId: paid.id,
          siteDomain: `checked-${run}.example`,
          status: "submitted",
          listingUrl: `https://checked-${run}.example/listing`,
          submittedAt: at(-24 * HOUR),
          checkedAt: at(-2 * HOUR),
        },
      })
    ).id;
    await db.directoryTask.createMany({
      data: Array.from({ length: 12 }, (_, index) => ({
        orderId: paid.id,
        siteDomain: `new${index}-${run}.example`,
        status: "submitted",
        listingUrl: `https://new${index}-${run}.example/listing`,
        submittedAt: at(-HOUR),
      })),
    });
  });

  afterAll(async () => {
    if (!db) return;
    await db.user.delete({ where: { id: user } });
    await db.$disconnect();
  });

  it("checks every due listing in one go, a few at a time", async () => {
    let open = 0;
    let most = 0;
    const fetcher = vi.fn(async (url: string) => {
      open++;
      most = Math.max(most, open);
      await new Promise((resolve) => setTimeout(resolve, 5));
      open--;
      return new Response(
        url.includes("new0-") ? `<a href="https://${user}.example">` : "",
      );
    });
    expect(
      await queue.checkLiveListings(fetcher as unknown as typeof fetch, T),
    ).toEqual({ checked: 12, live: 1 });
    expect(most).toBeLessThanOrEqual(8);
    expect(most).toBeGreaterThan(1);
    // The one checked two hours ago, in this round, waits for the next.
    expect(fetcher.mock.calls.map(([url]) => url)).not.toContain(
      `https://checked-${run}.example/listing`,
    );
  });

  it("sleeps until the next retry, then the next check", async () => {
    expect(await queue.nextDueAt(T)).toBe(at(40 * MINUTE).getTime());
    await db.directoryTask.update({
      where: { id: retry },
      data: { status: "failed" },
    });
    // Every listing shares the next round, whenever it was last checked.
    expect(await queue.nextDueAt(T)).toBe(at(3 * HOUR).getTime());
    await db.directoryTask.update({
      where: { id: laterCheck },
      data: { status: "live" },
    });
    expect(await queue.nextDueAt(T)).toBe(at(3 * HOUR).getTime());
  });
});
