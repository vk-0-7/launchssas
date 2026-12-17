import { createHmac } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
  env: {
    DODO_PAYMENTS_API_KEY: "test-key",
    DODO_PAYMENTS_ENVIRONMENT: "test_mode",
    DODO_PAYMENTS_WEBHOOK_KEY:
      "whsec_" + Buffer.from("test-webhook-secret").toString("base64"),
  },
}));
vi.mock("~/env", () => ({ env: mocks.env }));
vi.mock("~/server/dodo-events", () => ({ handleDodoEvent: mocks.handle }));
vi.mock("~/server/email-notifications", () => ({
  deliverPendingEmails: vi.fn(),
}));
vi.mock("next/server", () => ({ after: vi.fn() }));
import { POST } from "./route";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.handle.mockResolvedValue(undefined);
});
function signed(tamper = false) {
  const body = JSON.stringify({
    type: "payment.succeeded",
    timestamp: new Date().toISOString(),
    data: { payment_id: "pay", metadata: {} },
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", "test-webhook-secret")
    .update(`evt-1.${timestamp}.${body}`)
    .digest("base64");
  return new Request("http://localhost/api/billing/webhook", {
    method: "POST",
    headers: {
      "webhook-id": "evt-1",
      "webhook-timestamp": timestamp,
      "webhook-signature": "v1," + signature,
    },
    body: tamper ? body.replace("pay", "altered") : body,
  });
}
it("verifies Dodo signatures before processing an event", async () => {
  expect((await POST(signed())).status).toBe(200);
  expect(mocks.handle).toHaveBeenCalledOnce();
});
it("rejects a tampered webhook", async () => {
  expect((await POST(signed(true))).status).toBe(401);
  expect(mocks.handle).not.toHaveBeenCalled();
});
it("returns a retryable error if fulfillment fails", async () => {
  mocks.handle.mockRejectedValue(new Error("database unavailable"));
  expect((await POST(signed())).status).toBe(500);
});
