import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { exclusive } from "~/test/exclusive";
import type { db as Db } from "~/server/db";
import type * as Orders from "~/server/directory/orders";
import type * as Queue from "./queue";

const database = process.env.LAUNCH_TEST_DATABASE;

/**
 * Two customers buy at about the same time. The worker must finish the
 * first order's ready directories before starting the second's, use the
 * second only while the first is waiting (for an email or a retry), and
 * go back to the first as soon as it has work again.
 */
describe.skipIf(!database)("two orders at once", () => {
  let release: (() => Promise<void>) | undefined;
  let db: typeof Db;
  let orders: typeof Orders;
  let queue: typeof Queue;
  const run = randomUUID().slice(0, 8);
  const [alice, bob] = ["fair-a-" + run, "fair-b-" + run];
  // Sorted names, so the bundled priority order (by domain here) is known.
  const open = [1, 2, 3, 4].map((n) => `o${n}-${run}.example`);
  const account = [1, 2].map((n) => `x${n}-${run}.example`);
  let logo = "";
  let orderA = "";
  let orderB = "";
  let orderC = "";

  const owner = async (taskId: string) => {
    const task = await db.directoryTask.findUniqueOrThrow({
      where: { id: taskId },
      select: { orderId: true, siteDomain: true },
    });
    return [
      task.orderId === orderA ? "A" : task.orderId === orderB ? "B" : "C",
      task.siteDomain,
    ] as const;
  };
  const submit = (taskId: string) =>
    queue.recordResult(taskId, 1, {
      outcome: { kind: "submitted", listingUrl: null, note: "" },
      log: [],
      proof: null,
    });
  /** One worker slot: claim, "submit", repeat. Returns who it worked for. */
  async function work(limit: number) {
    const done: (readonly [string, string])[] = [];
    for (let i = 0; i < limit; i++) {
      const id = await queue.claimTask();
      if (!id) break;
      done.push(await owner(id));
      await submit(id);
    }
    return done;
  }
  const order = (userId: string, n: number) =>
    orders.createOrder(userId, {
      plan: "starter",
      website: `https://fair-${n}-${run}.example/`,
      name: "App " + n,
      tagline: "Lists itself",
      description: "A product that gets listed on directories.",
      category: "Productivity",
      logo,
      screenshot: "",
      details: { pricing: "", tags: "", twitter: "", makerName: "" },
    });

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "inbox.test.example");
    vi.stubEnv("AUTH_SECRET", "a-test-secret-that-is-long-enough-123");
    release = await exclusive("submission-sites");
    ({ db } = await import("~/server/db"));
    orders = await import("~/server/directory/orders");
    queue = await import("./queue");
    await db.directoryTask.deleteMany({});
    await db.submissionSite.deleteMany({});
    await db.submissionSite.createMany({
      data: [
        ...open.map((domain) => ({ domain, name: domain, access: "open" })),
        ...account.map((domain) => ({
          domain,
          name: domain,
          access: "account",
        })),
      ].map((site) => ({ ...site, mode: "auto" })),
    });
    await db.user.createMany({
      data: [alice, bob].map((id) => ({ id, email: id + "@example.com" })),
    });
    logo =
      "data:image/webp;base64," +
      (
        await sharp({
          create: { width: 200, height: 200, channels: 3, background: "#0a0" },
        })
          .webp()
          .toBuffer()
      ).toString("base64");
  });

  afterAll(async () => {
    await db.directoryOrder.deleteMany({
      where: { userId: { in: [alice, bob] } },
    });
    await db.submissionSite.deleteMany({
      where: { domain: { in: [...open, ...account] } },
    });
    await db.user.deleteMany({ where: { id: { in: [alice, bob] } } });
    await db.$disconnect();
    await release?.();
    vi.unstubAllEnvs();
  });

  it("queues both orders when they are paid at the same moment", async () => {
    const [a, b] = await Promise.all([order(alice, 1), order(bob, 2)]);
    orderA = (a as { id: string }).id;
    orderB = (b as { id: string }).id;
    expect(
      await Promise.all([
        orders.markOrderPaid(orderA, "pay_a"),
        orders.markOrderPaid(orderB, "pay_b"),
      ]),
    ).toEqual(["paid", "paid"]);
    // Make the payment order certain: Alice paid a second before Bob.
    await db.directoryOrder.update({
      where: { id: orderA },
      data: { paidAt: new Date(Date.now() - 1000) },
    });
    for (const id of [orderA, orderB])
      expect(await db.directoryTask.count({ where: { orderId: id } })).toBe(6);
  });

  it("never gives two slots the same directory, and both go to the first order", async () => {
    const both = await Promise.all([queue.claimTask(), queue.claimTask()]);
    const owners = await Promise.all(both.map((id) => owner(id!)));
    expect(owners.map(([who]) => who)).toEqual(["A", "A"]);
    expect(owners[0]![1]).not.toBe(owners[1]![1]);
    await Promise.all(both.map((id) => submit(id!)));
  });

  it("does all of the first order's ready directories, in priority order, before the second", async () => {
    // Alice has no email yet, so only her other open forms are ready.
    expect(await work(2)).toEqual([
      ["A", open[2]],
      ["A", open[3]],
    ]);
    // Nothing of Alice's is ready now: Bob gets the gap.
    expect(await work(1)).toEqual([["B", open[0]]]);
  });

  it("goes back to the first order as soon as it has work again", async () => {
    // Alice connects her email: her account directories are ready, and come
    // before the rest of Bob's.
    const { setListingEmail } = await import("~/server/directory/inbox");
    expect(await setListingEmail(alice, "direct")).toMatchObject({ ok: true });
    expect(await work(2)).toEqual([
      ["A", account[0]],
      ["A", account[1]],
    ]);
    // Alice's order is finished.
    expect(
      (await db.directoryOrder.findUniqueOrThrow({ where: { id: orderA } }))
        .completedAt,
    ).not.toBeNull();
    // Bob's open forms carry on, in order; his account ones wait for his email.
    expect(await work(10)).toEqual([
      ["B", open[1]],
      ["B", open[2]],
      ["B", open[3]],
    ]);
  });

  it("lets a retry wait without blocking the other order, then puts it first again", async () => {
    // A third customer pays after Bob; Bob's account sites are still waiting.
    const carol = "fair-c-" + run;
    await db.user.create({
      data: { id: carol, email: carol + "@example.com" },
    });
    const c = (await order(carol, 3)) as { id: string };
    orderC = c.id;
    await orders.markOrderPaid(c.id, "pay_c");
    await orders.markOrderPaid(c.id, "pay_c");
    const { setListingEmail } = await import("~/server/directory/inbox");
    await setListingEmail(bob, "direct");

    // Bob's first account directory fails: it waits 30 minutes to retry.
    const failing = (await queue.claimTask())!;
    expect(await owner(failing)).toEqual(["B", account[0]]);
    await queue.recordResult(failing, 1, {
      outcome: { kind: "error", message: "timeout" },
      log: [],
      proof: null,
    });
    // Bob's other ready one still comes before Carol.
    expect(await work(1)).toEqual([["B", account[1]]]);
    // Bob only has the retry left, not due yet: Carol uses the gap.
    const carolFirst = (await queue.claimTask())!;
    expect(
      (await db.directoryTask.findUniqueOrThrow({ where: { id: carolFirst } }))
        .orderId,
    ).toBe(c.id);
    await submit(carolFirst);
    // The retry is due: Bob goes first again.
    await db.directoryTask.update({
      where: { id: failing },
      data: { runAfter: new Date(Date.now() - 1000) },
    });
    expect(await work(1)).toEqual([["B", account[0]]]);
    expect(
      (await db.directoryOrder.findUniqueOrThrow({ where: { id: orderB } }))
        .completedAt,
    ).not.toBeNull();

    // A task left "running" by a killed worker returns to the queue and is
    // picked up again, still ahead of nobody else's (only Carol is left).
    const stuck = (await queue.claimTask())!;
    await db.directoryTask.update({
      where: { id: stuck },
      data: { claimedAt: new Date(Date.now() - 21 * 60 * 1000) },
    });
    expect(await queue.sweep()).toMatchObject({ stale: 1 });
    const again = await queue.claimTask();
    expect(again).toBe(stuck);
    await submit(again!);
    await db.directoryOrder.deleteMany({ where: { userId: carol } });
    await db.user.delete({ where: { id: carol } });
  });
});
