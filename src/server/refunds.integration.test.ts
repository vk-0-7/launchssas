import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Admin from "~/server/admin";
import type * as DirectoryAdmin from "~/server/directory/admin";

const database = process.env.LAUNCH_TEST_DATABASE;
const refunds = { create: vi.fn() };
const payments = { retrieve: vi.fn() };
vi.mock("~/server/dodo", () => ({ dodo: () => ({ refunds, payments }) }));

describe.skipIf(!database)("policy refunds", () => {
  let db: typeof Db;
  let admin: typeof Admin;
  let directory: typeof DirectoryAdmin;
  const run = randomUUID().slice(0, 8);
  const adminId = "rf-admin-" + run;
  const maker = "rf-maker-" + run;
  const site = (name: string) => `https://rf-${name}-${run}.example/`;

  async function order(
    name: string,
    statuses: string[],
    extra: {
      completedAt?: Date;
      checkoutId?: string;
      priceCents?: number;
    } = {},
  ) {
    const created = await db.directoryOrder.create({
      data: {
        userId: maker,
        website: site(name),
        name,
        tagline: "t",
        description: "d",
        category: "Other",
        logo: "",
        details: {},
        status: "paid",
        paymentId: "pay_" + name + run,
        directoryLimit: 10,
        priceCents: 4900,
        ...extra,
      },
    });
    await db.directoryTask.createMany({
      data: statuses.map((status, index) => ({
        orderId: created.id,
        siteDomain: `d${index}.example`,
        status,
      })),
    });
    return created.id;
  }

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    admin = await import("~/server/admin");
    directory = await import("~/server/directory/admin");
    await db.user.createMany({
      data: [adminId, maker].map((id) => ({ id, email: id + "@example.com" })),
    });
  });
  beforeEach(() => {
    refunds.create.mockReset();
    refunds.create.mockResolvedValue({ refund_id: "ref_1", status: "pending" });
    payments.retrieve.mockReset();
    payments.retrieve.mockResolvedValue({
      product_cart: [{ product_id: "prod_x", quantity: 1 }],
    });
  });
  afterAll(async () => {
    if (!db) return;
    await db.directoryOrder.deleteMany({ where: { userId: maker } });
    await db.productLaunch.deleteMany({ where: { userId: maker } });
    await db.adminAction.deleteMany({ where: { adminId } });
    await db.emailNotification.deleteMany({ where: { userId: maker } });
    await db.user.deleteMany({ where: { id: { in: [adminId, maker] } } });
  });

  it("refunds an order in full before submissions start", async () => {
    const id = await order("fresh", ["queued", "needs_manual"]);
    expect(await directory.refundOrder(adminId, id, false)).toMatchObject({
      ok: true,
    });
    expect(refunds.create).toHaveBeenCalledWith(
      expect.objectContaining({ payment_id: "pay_fresh" + run }),
    );
    expect(refunds.create.mock.calls[0]![0].items).toBeUndefined();
    const after = await db.directoryOrder.findUniqueOrThrow({
      where: { id },
      include: { tasks: true },
    });
    expect(after.status).toBe("refunded");
    expect(after.tasks.every((task) => task.status === "skipped")).toBe(true);
    expect(await directory.refundOrder(adminId, id, false)).toMatchObject({
      ok: false,
    });
  });

  it("refuses while submissions run, then refunds the shortfall", async () => {
    const id = await order("short", ["submitted", "live", "queued"]);
    expect(await directory.refundOrder(adminId, id, false)).toMatchObject({
      ok: false,
    });
    await db.directoryTask.updateMany({
      where: { orderId: id, status: "queued" },
      data: { status: "failed" },
    });
    await db.directoryOrder.update({
      where: { id },
      data: { completedAt: new Date() },
    });
    const listed = await directory.listOrderRefunds(site("short"));
    expect(listed[0]!.quote).toMatchObject({ kind: "shortfall", cents: 3920 });
    expect(await directory.refundOrder(adminId, id, false)).toMatchObject({
      ok: true,
    });
    expect(refunds.create).toHaveBeenCalledWith(
      expect.objectContaining({
        currency: "USD",
        items: [{ item_id: "prod_x", amount: 3920 }],
      }),
    );
    const after = await db.directoryOrder.findUniqueOrThrow({ where: { id } });
    expect(after).toMatchObject({ status: "paid", refundedCents: 3920 });
    expect(await directory.refundOrder(adminId, id, false)).toMatchObject({
      ok: false,
    });
  });

  it("refunds only the launch share of a bundle whose submissions started", async () => {
    const checkoutId = "co_started" + run;
    const launch = await db.productLaunch.create({
      data: {
        userId: maker,
        name: "Bundle",
        tagline: "t",
        website: site("bundle"),
        details: {},
        logo: "",
        gallery: [],
        plan: "Bundle",
        total: 9900,
        paymentId: "pay_bundle" + run,
        checkoutId,
      },
    });
    const id = await order("bundle", ["submitted", "queued"], {
      checkoutId,
      priceCents: 9900,
    });
    expect(await admin.refundLaunch(adminId, launch.id, "")).toMatchObject({
      ok: true,
    });
    expect(refunds.create).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ item_id: "prod_x", amount: 499 }] }),
    );
    const after = await db.directoryOrder.findUniqueOrThrow({ where: { id } });
    expect(after.status).toBe("paid");
  });

  it("refunds a bundle in full and stops its order before work starts", async () => {
    const checkoutId = "co_fresh" + run;
    const launch = await db.productLaunch.create({
      data: {
        userId: maker,
        name: "Bundle 2",
        tagline: "t",
        website: site("bundle2"),
        details: {},
        logo: "",
        gallery: [],
        plan: "Bundle",
        total: 9900,
        paymentId: "pay_bundle2" + run,
        checkoutId,
      },
    });
    const id = await order("bundle2", ["queued"], {
      checkoutId,
      priceCents: 9900,
    });
    // The directory part alone, from the orders tab, is the bundle minus the launch.
    const [row] = await directory.listOrderRefunds(id);
    expect(row).toMatchObject({ bundled: true, paidCents: 9401 });
    expect(await admin.refundLaunch(adminId, launch.id, "")).toMatchObject({
      ok: true,
    });
    expect(refunds.create.mock.calls[0]![0].items).toBeUndefined();
    const after = await db.directoryOrder.findUniqueOrThrow({ where: { id } });
    expect(after.status).toBe("refunded");
  });
});
