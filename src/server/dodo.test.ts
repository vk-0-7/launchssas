import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ product: vi.fn(), checkout: vi.fn() }));
vi.mock("~/env", () => ({
  env: {
    DODO_PAYMENTS_API_KEY: "test-key",
    DODO_PAYMENTS_ENVIRONMENT: "test_mode",
    NEXT_PUBLIC_APP_URL: "http://localhost:3042",
  },
}));
vi.mock("dodopayments", () => ({
  default: class {
    products = { retrieve: mocks.product };
    checkoutSessions = { create: mocks.checkout };
  },
}));
import { createDodoCheckout } from "./dodo";
const input = {
  productId: "ad-weekly",
  priceCents: 499,
  interval: "week" as const,
  email: "user@example.com",
  name: "User",
  metadata: { ad_id: "ad" },
  returnPath: "/dashboard/ads",
  cancelPath: "/dashboard/ads/new",
};
const price = {
  type: "recurring_price",
  currency: "USD",
  price: 499,
  payment_frequency_interval: "Week",
  payment_frequency_count: 1,
  trial_period_days: 0,
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.product.mockResolvedValue({ price });
  mocks.checkout.mockResolvedValue({
    checkout_url: "https://checkout.dodopayments.com/session/test",
    session_id: "cs",
  });
});
it("creates Dodo hosted checkout using the fixed recurring product and no trial", async () => {
  await createDodoCheckout(input);
  expect(mocks.checkout).toHaveBeenCalledWith(
    expect.objectContaining({
      product_cart: [{ product_id: "ad-weekly", quantity: 1 }],
      subscription_data: { trial_period_days: 0 },
      return_url: "http://localhost:3042/dashboard/ads",
      cancel_url: "http://localhost:3042/dashboard/ads/new",
    }),
  );
});
it.each([
  { price: 500 },
  { payment_frequency_interval: "Month" },
  { payment_frequency_count: 2 },
  { trial_period_days: 7 },
  { type: "one_time_price" },
])("rejects a misconfigured weekly product %j", async (override) => {
  mocks.product.mockResolvedValue({ price: { ...price, ...override } });
  await expect(createDodoCheckout(input)).rejects.toThrow(
    "price or billing interval",
  );
  expect(mocks.checkout).not.toHaveBeenCalled();
});
it("rejects an untrusted checkout redirect", async () => {
  mocks.checkout.mockResolvedValue({
    checkout_url: "https://attacker.example",
    session_id: "cs",
  });
  await expect(createDodoCheckout(input)).rejects.toThrow();
});
