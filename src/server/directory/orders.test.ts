import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
  findOrder: vi.fn(),
  update: vi.fn(),
  tasks: vi.fn(),
  inbox: vi.fn(),
  sites: vi.fn(),
  existingTasks: vi.fn(),
  notify: vi.fn(),
}));
vi.mock("~/server/db", () => {
  const db = {
    directoryOrder: {
      findFirst: mocks.findFirst,
      create: mocks.create,
      findUnique: mocks.findOrder,
      update: mocks.update,
    },
    directoryTask: { createMany: mocks.tasks, findMany: mocks.existingTasks },
    listingInbox: { findUnique: mocks.inbox },
    emailNotification: { createMany: mocks.notify },
  };
  return {
    db: {
      ...db,
      $transaction: async (fn: (tx: typeof db) => unknown) => fn(db),
    },
  };
});
vi.mock("~/server/launch-images", () => ({
  normalizeLaunchImage: async (data: string) => data,
}));
vi.mock("~/server/publish", () => ({ isUniqueViolation: () => false }));
vi.mock(import("./sites"), async (importOriginal) => ({
  ...(await importOriginal()),
  orderSites: mocks.sites,
}));
import {
  createOrder,
  markOrderPaid,
  orderInput,
  upgradeFreeOrder,
} from "./orders";
const input = {
  website: "https://example.com/",
  name: "Example",
  tagline: "A product for founders",
  description: "A product that helps founders launch their websites.",
  category: "Productivity",
  logo: "data:image/webp;base64,aGVsbG8=",
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.findFirst.mockResolvedValue(null);
  mocks.create.mockResolvedValue({ id: "order-id" });
  mocks.update.mockResolvedValue({ userId: "owner", name: "Example" });
  mocks.inbox.mockResolvedValue({ status: "verified" });
  mocks.sites.mockResolvedValue(
    Array.from({ length: 350 }, (_, i) => ({
      domain: `site-${i}.example`,
      // Every third directory has an open form.
      access: i % 3 ? "account" : "open",
      mode: "auto",
    })),
  );
});
it.each([
  ["starter", 4900, 100],
  ["growth", 9900, 250],
])(
  "persists the purchased price and submission limit for %s",
  async (plan, priceCents, directoryLimit) => {
    await createOrder("owner", orderInput.parse({ ...input, plan }));
    expect(mocks.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ priceCents, directoryLimit }),
      select: { id: true },
    });
  },
);
it.each([100, 250])(
  "queues exactly the purchased %i submissions from a larger catalog",
  async (directoryLimit) => {
    mocks.findOrder.mockResolvedValue({
      status: "pending_payment",
      issue: null,
      directoryLimit,
      priceCents: 4900,
    });
    expect(await markOrderPaid("order-id", "pay-id")).toBe("paid");
    const data = mocks.tasks.mock.calls[0]![0].data as {
      siteDomain: string;
      status?: string;
    }[];
    expect(data).toHaveLength(directoryLimit);
    expect(new Set(data.map((task) => task.siteDomain)).size).toBe(
      directoryLimit,
    );
    // Every directory starts queued for the agent; none wait for a person.
    expect(data.every((task) => !task.status)).toBe(true);
    mocks.findOrder.mockResolvedValue({
      status: "paid",
      issue: null,
      directoryLimit,
    });
    expect(await markOrderPaid("order-id", "pay-id")).toBe("already");
    expect(mocks.tasks).toHaveBeenCalledOnce();
  },
);

it("gives a free order only open-form directories and asks for no email", async () => {
  mocks.inbox.mockResolvedValue(null);
  mocks.findOrder.mockResolvedValue({
    status: "pending_payment",
    issue: null,
    directoryLimit: 20,
    priceCents: 0,
  });
  expect(await markOrderPaid("order-id", null)).toBe("paid");
  const data = mocks.tasks.mock.calls[0]![0].data as { siteDomain: string }[];
  expect(data).toHaveLength(20);
  // site-0, site-3, site-6 ...: the open forms, best first.
  expect(data.map((task) => task.siteDomain)).toEqual(
    Array.from({ length: 20 }, (_, i) => `site-${i * 3}.example`),
  );
  expect(mocks.notify).not.toHaveBeenCalled();
});

it("adds a paid plan on top of a free order once per payment", async () => {
  mocks.inbox.mockResolvedValue(null);
  const free = {
    status: "paid",
    issue: null,
    priceCents: 0,
    paymentId: null,
    checkoutId: "free:order-id",
    userId: "owner",
    name: "Example",
  };
  mocks.findOrder.mockResolvedValue(free);
  mocks.existingTasks.mockResolvedValue(
    Array.from({ length: 20 }, (_, i) => ({
      siteDomain: `site-${i * 3}.example`,
    })),
  );
  expect(await upgradeFreeOrder("order-id", "starter", "pay-1")).toBe(
    "upgraded",
  );
  const data = mocks.tasks.mock.calls[0]![0].data as { siteDomain: string }[];
  expect(data).toHaveLength(100);
  const free20 = new Set(
    Array.from({ length: 20 }, (_, i) => `site-${i * 3}.example`),
  );
  expect(data.some((task) => free20.has(task.siteDomain))).toBe(false);
  expect(mocks.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        priceCents: 4900,
        directoryLimit: { increment: 100 },
        paymentId: "pay-1",
      }),
    }),
  );
  // Paid directories include sign-ups, so the customer is asked for an email.
  expect(mocks.notify).toHaveBeenCalledOnce();

  // A redelivered webhook changes nothing.
  mocks.findOrder.mockResolvedValue({
    ...free,
    priceCents: 4900,
    paymentId: "pay-1",
  });
  expect(await upgradeFreeOrder("order-id", "starter", "pay-1")).toBe(
    "already",
  );
  // A second payment can't stack on an upgraded order.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  expect(await upgradeFreeOrder("order-id", "growth", "pay-2")).toBe(
    "not_free",
  );
  expect(mocks.tasks).toHaveBeenCalledOnce();
  // A paid order that never was a free gift can't be upgraded.
  mocks.findOrder.mockResolvedValue({ ...free, checkoutId: "cks_1" });
  expect(await upgradeFreeOrder("order-id", "growth", "pay-3")).toBe(
    "not_free",
  );
});
