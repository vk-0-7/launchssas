import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Dashboard from "./dashboard";
import type * as Orders from "./orders";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("directory dashboard", () => {
  let db: typeof Db;
  let dashboard: typeof Dashboard;
  let orders: typeof Orders;
  const run = randomUUID().slice(0, 8);
  const owner = "dd-owner-" + run;
  const other = "dd-other-" + run;
  const order = "ddorder" + run;
  const task = "ddtask" + run;
  const proof =
    "data:image/jpeg;base64," + Buffer.from("proof").toString("base64");

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    dashboard = await import("./dashboard");
    orders = await import("./orders");
    for (const id of [owner, other])
      await db.user.create({ data: { id, email: `${id}@example.com` } });
    await db.directoryOrder.create({
      data: {
        id: order,
        userId: owner,
        website: `https://${run}.example/`,
        name: "Dash",
        tagline: "Old",
        description: "A description that is long enough",
        category: "Other",
        logo: "",
        details: { pricing: "Free" },
        status: "paid",
        paidAt: new Date(),
        priceCents: 4900,
        tasks: {
          create: [
            {
              id: task,
              siteDomain: "one.example",
              status: "submitted",
              submittedAt: new Date(),
              proof,
            },
            {
              siteDomain: "two.example",
              status: "needs_manual",
              reason: "phone_required",
              proof,
            },
          ],
        },
      },
    });
    await db.inboundEmail.createMany({
      data: [
        ["hi@mail.one.example", "Verify your email"],
        ["x@example.com", "Forwarding check LMS-123456"],
      ].map(([from, subject]) => ({
        userId: owner,
        messageId: randomUUID(),
        fromAddress: from!,
        fromDomain: from!.split("@")[1]!,
        subject: subject!,
        text: "",
        links: [],
        codes: [],
      })),
    });
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: [owner, other] } } });
    vi.unstubAllEnvs();
  });

  it("shows an order only to its owner", async () => {
    expect(await dashboard.loadDashboard(order, other)).toBeNull();
    const view = (await dashboard.loadDashboard(order, owner))!;
    expect(view.phoneWanted).toBe(1);
    expect(view.tasks.find((t) => t.id === task)).toMatchObject({
      group: "review",
      proof: true,
    });
    expect(view.tasks.filter((t) => t.proof)).toHaveLength(1);
    // Our own forwarding test isn't listed.
    expect(view.mail).toHaveLength(1);
    expect(view.mail[0]).toMatchObject({
      kind: "verification",
      handled: true,
      site: "one.example",
    });
    expect(JSON.stringify(view)).not.toContain(proof);
  });

  it("serves proof only to the owner", async () => {
    expect(await dashboard.loadProof(order, task, other)).toBeNull();
    expect((await dashboard.loadProof(order, task, owner))?.toString()).toBe(
      "proof",
    );
  });

  it("updates details until the order is finished", async () => {
    const input = orders.orderDetailsInput.parse({
      tagline: "New",
      description: "Another description that is long enough",
      tags: "",
      twitter: "",
      makerName: "",
      phone: "+1 555 010 0199",
      address: "1 Main St",
    });
    expect(
      orders.orderDetailsInput.safeParse({ ...input, phone: "call me" })
        .success,
    ).toBe(false);
    expect(await orders.updateOrderDetails(order, other, input)).toBe(false);
    expect(await orders.updateOrderDetails(order, owner, input)).toBe(true);
    expect(
      await db.directoryOrder.findUnique({ where: { id: order } }),
    ).toMatchObject({
      tagline: "New",
      details: { pricing: "Free", phone: "+1 555 010 0199" },
    });
    await db.directoryOrder.update({
      where: { id: order },
      data: { completedAt: new Date() },
    });
    expect(await orders.updateOrderDetails(order, owner, input)).toBe(false);
  });
});
