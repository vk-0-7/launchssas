import sharp from "sharp";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  billing: vi.fn(),
  env: {
    DODO_PAYMENTS_API_KEY: "test-key",
    NEXT_PUBLIC_APP_URL: "http://localhost:3042",
    DODO_PAYMENTS_WEBHOOK_KEY: "test-secret",
  },
}));
vi.mock("~/lib/auth", () => ({ auth: { api: { getSession: mocks.session } } }));
vi.mock("~/env", () => ({ env: mocks.env }));
vi.mock("~/server/db", () => ({
  db: { adBooking: { create: mocks.create, update: mocks.update } },
}));
vi.mock("~/server/dodo", () => ({ createDodoCheckout: mocks.billing }));
import { POST } from "./route";
const details = {
  website: "example.com",
  name: "Example",
  tagline: "A product",
  slot: "left",
  renewalConsent: true,
};
const request = (body: unknown = details) =>
  new Request("http://localhost/api/ads/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DODO_AD_WEEKLY_PRODUCT_ID", "weekly-499");
  vi.stubEnv("DODO_PAYMENTS_WEBHOOK_KEY", "test-secret");
  mocks.env.DODO_PAYMENTS_API_KEY = "test-key";
  mocks.session.mockResolvedValue({
    user: { id: "user-id", email: "owner@example.com" },
  });
  mocks.create.mockResolvedValue({ id: "ad-id" });
  mocks.billing.mockResolvedValue({
    session_id: "checkout-id",
    checkout_url: "https://checkout.dodopayments.com/session/test",
  });
  mocks.update.mockResolvedValue({});
});
afterEach(() => vi.unstubAllEnvs());
it("uses a server-selected weekly plan and stores explicit renewal consent", async () => {
  const result = await POST(request({ ...details, price: 0 }));
  expect(result.status).toBe(200);
  expect(mocks.billing).toHaveBeenCalledWith(
    expect.objectContaining({
      productId: "weekly-499",
      priceCents: 499,
      interval: "week",
      metadata: expect.objectContaining({ ad_id: "ad-id" }),
    }),
  );
  expect(mocks.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      priceCents: 499,
      userId: "user-id",
      renewalConsentAt: expect.any(Date),
      website: "https://example.com/",
    }),
  });
  expect(await result.json()).toEqual({
    url: "https://checkout.dodopayments.com/session/test",
  });
});
it("requires explicit consent to automatic renewal", async () => {
  expect(
    (await POST(request({ ...details, renewalConsent: false }))).status,
  ).toBe(400);
  expect(mocks.billing).not.toHaveBeenCalled();
});
it("requires sign-in", async () => {
  mocks.session.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
});
it("does not create checkout when configuration is missing", async () => {
  vi.stubEnv("DODO_AD_WEEKLY_PRODUCT_ID", "");
  expect((await POST(request())).status).toBe(503);
  expect(mocks.create).not.toHaveBeenCalled();
});
it("preserves a failed checkout for support without activating the ad", async () => {
  mocks.billing.mockRejectedValue(new Error("provider failure"));
  expect((await POST(request())).status).toBe(502);
  expect(mocks.update).toHaveBeenCalledWith({
    where: { id: "ad-id" },
    data: { status: "checkout_failed" },
  });
});

it("stores an imported logo and preview image with the ad booking", async () => {
  const image =
    "data:image/webp;base64," +
    (
      await sharp({
        create: { width: 80, height: 80, channels: 3, background: "orange" },
      })
        .webp()
        .toBuffer()
    ).toString("base64");
  const response = await POST(
    request({ ...details, logo: image, previewImage: image }),
  );
  expect(response.status).toBe(200);
  expect(mocks.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      logo: expect.stringMatching(/^data:image\/webp;base64,/),
      previewImage: expect.stringMatching(/^data:image\/webp;base64,/),
    }),
  });
});
