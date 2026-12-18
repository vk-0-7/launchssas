import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
  findOrder: vi.fn(),
  update: vi.fn(),
  tasks: vi.fn(),
  inbox: vi.fn(),
  sites: vi.fn(),
}));
vi.mock("~/server/db", () => {
  const db = {
    directoryOrder: {
      findFirst: mocks.findFirst,
      create: mocks.create,
      findUnique: mocks.findOrder,
      update: mocks.update,
    },
    directoryTask: { createMany: mocks.tasks },
    listingInbox: { findUnique: mocks.inbox },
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
vi.mock("./sites", () => ({ orderSites: mocks.sites }));
import { createOrder, markOrderPaid, orderInput } from "./orders";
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
      mode: "auto",
    })),
  );
});
it.each([
  ["starter", 4900, 100],
  ["growth", 9900, 300],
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
it.each([100, 300])(
  "queues exactly the purchased %i submissions from a larger catalog",
  async (directoryLimit) => {
    mocks.findOrder.mockResolvedValue({
      status: "pending_payment",
      issue: null,
      directoryLimit,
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
