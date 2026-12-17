import { beforeEach, expect, it, vi } from "vitest";
import type * as PublishModule from "./publish";
const mocks = vi.hoisted(() => ({
  payment: vi.fn(),
  launch: vi.fn(),
  live: vi.fn(),
  update: vi.fn(),
  publish: vi.fn(),
  ads: vi.fn(),
  order: vi.fn(),
  orderPaid: vi.fn(),
}));
vi.mock("./dodo", () => ({
  dodo: () => ({ payments: { retrieve: mocks.payment } }),
}));
vi.mock("./db", () => ({
  db: {
    productLaunch: {
      findUnique: mocks.launch,
      findFirst: mocks.live,
      update: mocks.update,
    },
    directoryOrder: { findUnique: mocks.order },
  },
}));
vi.mock("./publish", async (importOriginal) => ({
  isUniqueViolation: (await importOriginal<typeof PublishModule>())
    .isUniqueViolation,
  publish: mocks.publish,
}));
vi.mock("./directory/orders", () => ({ markOrderPaid: mocks.orderPaid }));
vi.mock("./ad-events", () => ({ handleAdEvent: mocks.ads }));
import { Prisma } from "@prisma/client";
import { handleDodoEvent } from "./dodo-events";
const duplicate = () =>
  new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "test",
  });
const payment = {
  status: "succeeded",
  payment_id: "pay",
  checkout_session_id: "cs",
  metadata: { launch_id: "launch", user_id: "owner" },
};
const event = {
  type: "payment.succeeded",
  data: { payment_id: "pay", metadata: payment.metadata },
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.payment.mockResolvedValue(payment);
  mocks.launch.mockResolvedValue({
    id: "launch",
    userId: "owner",
    website: "https://example.com/",
    checkoutId: "cs",
    published: false,
    issue: null,
  });
});
it("publishes a paid launch after retrieving a matching successful Dodo payment", async () => {
  await handleDodoEvent(event, "evt-1");
  expect(mocks.publish).toHaveBeenCalledWith("launch", "evt-1", "pay");
});
it("does not publish after a failed or mismatched payment", async () => {
  mocks.payment.mockResolvedValue({ ...payment, status: "failed" });
  await handleDodoEvent(event, "evt");
  mocks.payment.mockResolvedValue({ ...payment, checkout_session_id: "wrong" });
  await handleDodoEvent(event, "evt");
  expect(mocks.publish).not.toHaveBeenCalled();
});
it("does not republish a replayed event", async () => {
  mocks.launch.mockResolvedValue({
    id: "launch",
    userId: "owner",
    checkoutId: "cs",
    published: true,
  });
  await handleDodoEvent(event, "evt");
  expect(mocks.publish).not.toHaveBeenCalled();
});
it("flags a paid launch for refund when its website was listed meanwhile", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.publish.mockRejectedValue(duplicate());
  mocks.live.mockResolvedValue({ id: "other" });
  await expect(handleDodoEvent(event, "evt-1")).resolves.toBeUndefined();
  expect(mocks.update).toHaveBeenCalledWith({
    where: { id: "launch" },
    data: { issue: "duplicate_after_payment", paymentId: "pay" },
  });
});
it("does not flag a launch that a concurrent delivery already published", async () => {
  mocks.publish.mockRejectedValue(duplicate());
  mocks.launch
    .mockResolvedValueOnce({
      id: "launch",
      userId: "owner",
      website: "https://example.com/",
      checkoutId: "cs",
      published: false,
      issue: null,
    })
    .mockResolvedValueOnce({ published: true });
  await handleDodoEvent(event, "evt-1");
  expect(mocks.update).not.toHaveBeenCalled();
});
it("does not retry a launch already flagged for refund", async () => {
  mocks.launch.mockResolvedValue({
    id: "launch",
    userId: "owner",
    website: "https://example.com/",
    checkoutId: "cs",
    published: false,
    issue: "duplicate_after_payment",
  });
  await handleDodoEvent(event, "evt");
  expect(mocks.publish).not.toHaveBeenCalled();
});
it("still fails the webhook on other publication errors", async () => {
  mocks.publish.mockRejectedValue(new Error("database down"));
  await expect(handleDodoEvent(event, "evt")).rejects.toThrow("database down");
  expect(mocks.update).not.toHaveBeenCalled();
});
const bundle = (published: boolean) => ({
  id: "launch",
  userId: "owner",
  plan: "Bundle",
  checkoutId: "cs",
  published,
  issue: null,
});
it("publishes a bundle and starts its directory order", async () => {
  mocks.publish.mockResolvedValue(undefined);
  mocks.launch.mockResolvedValue(bundle(false));
  mocks.order.mockResolvedValue({ id: "order" });
  await handleDodoEvent(event, "evt");
  expect(mocks.publish).toHaveBeenCalledOnce();
  expect(mocks.orderPaid).toHaveBeenCalledWith("order", "pay");
});
it("finishes a bundle's directory order when a redelivery finds it published", async () => {
  mocks.launch.mockResolvedValue(bundle(true));
  mocks.order.mockResolvedValue({ id: "order" });
  await handleDodoEvent(event, "evt");
  expect(mocks.publish).not.toHaveBeenCalled();
  expect(mocks.orderPaid).toHaveBeenCalledWith("order", "pay");
});
it("does not start directories for a bundle that needs a refund", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.publish.mockRejectedValue(duplicate());
  mocks.live.mockResolvedValue({ id: "other" });
  mocks.launch.mockResolvedValue(bundle(false));
  await handleDodoEvent(event, "evt");
  expect(mocks.orderPaid).not.toHaveBeenCalled();
});
