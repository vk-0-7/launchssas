import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  payment: vi.fn(),
  launch: vi.fn(),
  publish: vi.fn(),
  ads: vi.fn(),
}));
vi.mock("./dodo", () => ({
  dodo: () => ({ payments: { retrieve: mocks.payment } }),
}));
vi.mock("./db", () => ({
  db: { productLaunch: { findUnique: mocks.launch } },
}));
vi.mock("./publish", () => ({ publish: mocks.publish }));
vi.mock("./ad-events", () => ({ handleAdEvent: mocks.ads }));
import { handleDodoEvent } from "./dodo-events";
const payment = {
  status: "succeeded",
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
    checkoutId: "cs",
    published: false,
  });
});
it("publishes a paid launch after retrieving a matching successful Dodo payment", async () => {
  await handleDodoEvent(event, "evt-1");
  expect(mocks.publish).toHaveBeenCalledWith("launch", "evt-1");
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
