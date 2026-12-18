import { beforeEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  update: vi.fn(),
  subscription: vi.fn(),
  payment: vi.fn(),
  track: vi.fn(),
}));
vi.mock("./analytics", () => ({ trackServerEvent: mocks.track }));
vi.mock("./db", () => ({
  db: { adBooking: { findUnique: mocks.find, update: mocks.update } },
}));
vi.mock("./dodo", () => ({
  dodo: () => ({
    subscriptions: { retrieve: mocks.subscription },
    payments: { retrieve: mocks.payment },
  }),
}));
import { handleAdEvent } from "./ad-events";
const booking = {
  id: "ad-id",
  userId: "owner",
  checkoutId: "cs-1",
  subscriptionId: "sub-1",
  planIdentifier: "weekly-499",
  status: "active",
  paidUntil: new Date("2026-12-23T00:00:00Z"),
};
const subscription = {
  subscription_id: "sub-1",
  product_id: "weekly-499",
  status: "active",
  metadata: { ad_id: "ad-id", user_id: "owner" },
};
const payment = {
  payment_id: "pay-1",
  subscription_id: "sub-1",
  status: "succeeded",
  total_amount: 499,
  service_periods: [
    { subscription_id: "sub-1", ends_at: "2026-12-30T00:00:00Z" },
  ],
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.find.mockResolvedValue({ ...booking });
  mocks.update.mockResolvedValue({});
  mocks.subscription.mockResolvedValue({ ...subscription });
  mocks.payment.mockResolvedValue({ ...payment });
});
const paid = { type: "payment.succeeded", data: { payment_id: "pay-1" } };
it("credits only the service period covered by a successful Dodo payment", async () => {
  await handleAdEvent(paid);
  expect(mocks.update.mock.calls[0]![0].data.paidUntil).toEqual(
    new Date("2026-12-30T00:00:00Z"),
  );
});
it("does not credit an unpaid renewal", async () => {
  mocks.subscription.mockResolvedValue({ ...subscription, status: "on_hold" });
  await handleAdEvent({
    type: "subscription.on_hold",
    data: { subscription_id: "sub-1" },
  });
  expect(mocks.update.mock.calls[0]![0].data).toEqual({
    subscriptionId: "sub-1",
    status: "on_hold",
  });
});
it("does not extend coverage for replayed payments or usage-only payments", async () => {
  mocks.payment.mockResolvedValue({
    ...payment,
    service_periods: [
      { subscription_id: "sub-1", ends_at: "2026-12-23T00:00:00Z" },
    ],
  });
  await handleAdEvent(paid);
  expect(mocks.update.mock.calls[0]![0].data).not.toHaveProperty("paidUntil");
  mocks.payment.mockResolvedValue({ ...payment, service_periods: [] });
  await handleAdEvent(paid);
  expect(mocks.update.mock.calls[1]![0].data).not.toHaveProperty("paidUntil");
});
it("uses the current provider cancellation status", async () => {
  mocks.subscription.mockResolvedValue({
    ...subscription,
    status: "cancelled",
  });
  await handleAdEvent({
    type: "subscription.active",
    data: { subscription_id: "sub-1" },
  });
  expect(mocks.update.mock.calls[0]![0].data.status).toBe("cancelled");
});
it("rejects mismatched owners, products and checkout sessions", async () => {
  mocks.subscription.mockResolvedValue({
    ...subscription,
    product_id: "other",
  });
  await handleAdEvent(paid);
  expect(mocks.update).not.toHaveBeenCalled();
  mocks.subscription.mockResolvedValue(subscription);
  mocks.payment.mockResolvedValue({ ...payment, checkout_session_id: "other" });
  await handleAdEvent(paid);
  expect(mocks.update).not.toHaveBeenCalled();
});
it("counts the first paid week as a purchase and later ones as renewals", async () => {
  mocks.find.mockResolvedValue({ ...booking, paidUntil: null });
  await handleAdEvent(paid);
  expect(mocks.track).toHaveBeenLastCalledWith("Purchase: ad", {
    amount: 4.99,
  });
  mocks.find.mockResolvedValue({ ...booking });
  await handleAdEvent(paid);
  expect(mocks.track).toHaveBeenLastCalledWith("Ad renewed", { amount: 4.99 });
  // A replay that doesn't move the paid week forward isn't counted again.
  mocks.find.mockResolvedValue({
    ...booking,
    paidUntil: new Date("2026-12-30T00:00:00Z"),
  });
  await handleAdEvent(paid);
  expect(mocks.track).toHaveBeenCalledTimes(2);
});
