import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  checkout: vi.fn(),
  env: { DODO_PAYMENTS_API_KEY: "test-key" },
}));
vi.mock("~/lib/auth", () => ({ auth: { api: { getSession: mocks.session } } }));
vi.mock("~/env", () => ({ env: mocks.env }));
vi.mock("~/server/dodo", () => ({ createDodoCheckout: mocks.checkout }));
import { POST } from "./route";
const request = (body: unknown) =>
  new Request("https://example.com/api/billing/checkout", {
    method: "POST",
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DODO_STARTER_MONTHLY_PRODUCT_ID", "starter-monthly");
  vi.stubEnv("DODO_GROWTH_YEARLY_PRODUCT_ID", "growth-yearly");
  mocks.env.DODO_PAYMENTS_API_KEY = "test-key";
  mocks.session.mockResolvedValue({
    user: { id: "user", email: "user@example.com", name: "User" },
  });
  mocks.checkout.mockResolvedValue({
    checkout_url: "https://checkout.dodopayments.com/session/test",
    session_id: "cs-1",
  });
});
afterEach(() => vi.unstubAllEnvs());
it.each([
  ["starter", "monthly", "starter-monthly", 3900, "month"],
  ["growth", "yearly", "growth-yearly", 70800, "year"],
])(
  "selects the server-configured Dodo product for %s %s",
  async (plan, billingInterval, productId, priceCents, interval) => {
    expect((await POST(request({ plan, billingInterval }))).status).toBe(200);
    expect(mocks.checkout).toHaveBeenCalledWith(
      expect.objectContaining({
        productId,
        priceCents,
        interval,
        metadata: { user_id: "user", plan },
      }),
    );
  },
);
it("requires sign-in", async () => {
  mocks.session.mockResolvedValue(null);
  expect((await POST(request({ plan: "starter" }))).status).toBe(401);
});
it.each([
  { plan: "unknown" },
  { plan: "starter", customAmount: 1 },
  { plan: "starter", billingInterval: "weekly" },
])("rejects unsupported input", async (body) => {
  expect((await POST(request(body))).status).toBe(400);
  expect(mocks.checkout).not.toHaveBeenCalled();
});
it("stops checkout if Dodo is unconfigured", async () => {
  mocks.env.DODO_PAYMENTS_API_KEY = "";
  expect((await POST(request({ plan: "starter" }))).status).toBe(503);
  expect(mocks.checkout).not.toHaveBeenCalled();
});
it("handles provider failures", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.checkout.mockRejectedValue(new Error("provider error"));
  expect((await POST(request({ plan: "starter" }))).status).toBe(502);
  vi.restoreAllMocks();
});
