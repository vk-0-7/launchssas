import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { exclusive } from "~/test/exclusive";
import type { db as Db } from "~/server/db";
import type * as Orders from "./orders";
import type * as Dashboard from "./dashboard";
import type * as Queue from "~/worker/queue";

const database = process.env.LAUNCH_TEST_DATABASE;

/**
 * The free gift: open-form directories only, once per account, behind
 * paying customers in the queue, and upgradable to a paid plan once.
 */
describe.skipIf(!database)("free directory orders", () => {
  let release: (() => Promise<void>) | undefined;
  let db: typeof Db;
  let orders: typeof Orders;
  let dashboard: typeof Dashboard;
  let queue: typeof Queue;
  const run = randomUUID().slice(0, 8);
  const [gifted, payer] = ["free-a-" + run, "free-b-" + run];
  const open = [1, 2, 3].map((n) => `o${n}-${run}.example`);
  const account = [1, 2].map((n) => `x${n}-${run}.example`);
  let logo = "";
  let freeId = "";

  const input = (n: number) => ({
    plan: "free" as const,
    website: `https://free-${n}-${run}.example/`,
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
    orders = await import("./orders");
    dashboard = await import("./dashboard");
    queue = await import("~/worker/queue");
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
      data: [gifted, payer].map((id) => ({ id, email: id + "@example.com" })),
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
      where: { userId: { in: [gifted, payer] } },
    });
    await db.submissionSite.deleteMany({
      where: { domain: { in: [...open, ...account] } },
    });
    await db.user.deleteMany({ where: { id: { in: [gifted, payer] } } });
    await db.$disconnect();
    await release?.();
    vi.unstubAllEnvs();
  });

  it("starts a free order at once with open-form directories only", async () => {
    const result = await orders.claimFreeOrder(gifted, input(1));
    expect(result.ok).toBe(true);
    freeId = result.ok ? result.id : "";
    const order = await db.directoryOrder.findUniqueOrThrow({
      where: { id: freeId },
      include: { tasks: true },
    });
    expect(order).toMatchObject({
      status: "paid",
      priceCents: 0,
      directoryLimit: 20,
      paymentId: null,
      checkoutId: `free:${freeId}`,
    });
    expect(order.tasks.map((task) => task.siteDomain).sort()).toEqual(open);
    // No "connect your email" mail for a free order.
    expect(
      await db.emailNotification.count({ where: { userId: gifted } }),
    ).toBe(0);
    const view = await dashboard.loadDashboard(freeId, gifted);
    expect(view?.free).toBe(true);
  });

  it("gives the gift once per account", async () => {
    const again = await orders.claimFreeOrder(gifted, input(2));
    expect(again).toEqual({ ok: false, reason: "had_free", orderId: freeId });
  });

  it("runs paying customers first, even when they paid later", async () => {
    const paid = await orders.createOrder(payer, {
      ...input(3),
      plan: "starter",
    });
    if (!paid.ok) throw new Error("order not created");
    await db.directoryOrder.update({
      where: { id: paid.id },
      data: { checkoutId: "cks_" + run },
    });
    expect(await orders.markOrderPaid(paid.id, "pay_" + run)).toBe("paid");
    // The payer has no email yet, so only their open forms can run.
    const claimed: string[] = [];
    for (let i = 0; i < 6; i++) {
      const id = await queue.claimTask();
      if (!id) break;
      const task = await db.directoryTask.findUniqueOrThrow({
        where: { id },
        select: { orderId: true },
      });
      claimed.push(task.orderId === paid.id ? "paid" : "free");
      await queue.recordResult(id, 1, {
        outcome: { kind: "submitted", listingUrl: null, note: "" },
        log: [],
        proof: null,
      });
    }
    expect(claimed).toEqual(["paid", "paid", "paid", "free", "free", "free"]);
  });

  it("adds a paid plan to the free order once", async () => {
    expect(await orders.upgradeFreeOrder(freeId, "starter", "pay_up_" + run)).toBe(
      "upgraded",
    );
    const order = await db.directoryOrder.findUniqueOrThrow({
      where: { id: freeId },
      include: { tasks: { select: { siteDomain: true } } },
    });
    expect(order).toMatchObject({
      priceCents: 4900,
      directoryLimit: 120,
      paymentId: "pay_up_" + run,
      completedAt: null,
    });
    // The two sign-up directories it didn't have, on top of the open ones.
    expect(order.tasks.map((task) => task.siteDomain).sort()).toEqual(
      [...open, ...account].sort(),
    );
    // Paid directories include sign-ups, so now we ask for an email.
    expect(
      await db.emailNotification.count({
        where: { userId: gifted, dedupeKey: { endsWith: ":upgraded" } },
      }),
    ).toBe(1);
    expect(
      await orders.upgradeFreeOrder(freeId, "starter", "pay_up_" + run),
    ).toBe("already");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(
      await orders.upgradeFreeOrder(freeId, "growth", "pay_2_" + run),
    ).toBe("not_free");
    expect(await db.directoryTask.count({ where: { orderId: freeId } })).toBe(5);
    expect((await dashboard.loadDashboard(freeId, gifted))?.free).toBe(false);
    // Upgraded, but still the account's free gift.
    expect((await orders.claimFreeOrder(gifted, input(4))).ok).toBe(false);
  });

  it("sends a second done email when the upgraded order finishes", async () => {
    for (;;) {
      const id = await queue.claimTask();
      if (!id) break;
      await queue.recordResult(id, 1, {
        outcome: { kind: "submitted", listingUrl: null, note: "" },
        log: [],
        proof: null,
      });
    }
    // The sign-up directories wait for an email; finish them by hand.
    await db.directoryTask.updateMany({
      where: { orderId: freeId, status: "queued" },
      data: { status: "submitted" },
    });
    expect(await orders.completeOrderIfDone(db, freeId)).toBe(true);
    const done = await db.emailNotification.findMany({
      where: { userId: gifted, dedupeKey: { contains: ":done" } },
      select: { dedupeKey: true },
    });
    expect(done.map((row) => row.dedupeKey).sort()).toEqual([
      `directory-order:${freeId}:done`,
      `directory-order:${freeId}:done:upgraded`,
    ]);
  });
});
