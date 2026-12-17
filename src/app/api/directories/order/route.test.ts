import type * as Orders from "~/server/directory/orders";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  create: vi.fn(),
  checkout: vi.fn(),
  update: vi.fn(),
  env: { DODO_PAYMENTS_API_KEY: "test-key" },
}));
vi.mock("~/lib/auth", () => ({ auth: { api: { getSession: mocks.session } } }));
vi.mock("~/env", () => ({ env: mocks.env }));
vi.mock("~/server/db", () => ({
  db: { directoryOrder: { update: mocks.update } },
}));
vi.mock("~/server/dodo", () => ({ createDodoCheckout: mocks.checkout }));
vi.mock("~/server/directory/orders", async (original) => ({
  ...(await original<typeof Orders>()),
  createOrder: mocks.create,
}));
import { POST } from "./route";
const input = {
  website: "https://example.com/",
  name: "Example",
  tagline: "A product for founders",
  description: "A product that helps founders launch their websites.",
  category: "Productivity",
  logo: "data:image/webp;base64,aGVsbG8=",
};
const request = (body: unknown) =>
  new Request("http://localhost/api/directories/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DODO_DIRECTORY_100_PRODUCT_ID", "product-100");
  vi.stubEnv("DODO_DIRECTORY_300_PRODUCT_ID", "product-300");
  mocks.session.mockResolvedValue({
    user: { id: "owner", name: "Owner", email: "owner@example.com" },
  });
  mocks.create.mockResolvedValue({ ok: true, id: "order-id" });
  mocks.checkout.mockResolvedValue({
    session_id: "cs-id",
    checkout_url: "https://checkout.dodopayments.com/session/test",
  });
});
afterEach(() => vi.unstubAllEnvs());
it.each([
  ["starter", "product-100", 4900],
  ["growth", "product-300", 9900],
])(
  "uses the configured Dodo product and price for %s",
  async (plan, productId, priceCents) => {
    const response = await POST(request({ ...input, plan }));
    expect(response.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledWith(
      "owner",
      expect.objectContaining({ plan }),
    );
    expect(mocks.checkout).toHaveBeenCalledWith(
      expect.objectContaining({
        productId,
        priceCents,
        metadata: {
          directory_order_id: "order-id",
          user_id: "owner",
          directory_plan: plan,
        },
      }),
    );
  },
);
it("defaults older requests to the 100-directory package", async () => {
  expect((await POST(request(input))).status).toBe(200);
  expect(mocks.checkout).toHaveBeenCalledWith(
    expect.objectContaining({ priceCents: 4900 }),
  );
});
it("does not use the cheaper product when the 300-directory product is missing", async () => {
  vi.stubEnv("DODO_DIRECTORY_300_PRODUCT_ID", "");
  expect((await POST(request({ ...input, plan: "growth" }))).status).toBe(503);
  expect(mocks.create).not.toHaveBeenCalled();
  expect(mocks.checkout).not.toHaveBeenCalled();
});
it.each([
  { plan: "other" },
  { plan: "growth", priceCents: 4900 },
  { plan: "starter", directoryLimit: 300 },
])(
  "rejects unsupported plans and client-set price or limits",
  async (extra) => {
    expect((await POST(request({ ...input, ...extra }))).status).toBe(400);
    expect(mocks.checkout).not.toHaveBeenCalled();
  },
);
it("requires sign-in", async () => {
  mocks.session.mockResolvedValue(null);
  expect((await POST(request(input))).status).toBe(401);
});
