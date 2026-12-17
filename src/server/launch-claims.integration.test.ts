import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type { POST as LaunchPost } from "~/app/api/launch/route";
import type { handleDodoEvent as HandleDodoEvent } from "~/server/dodo-events";

const mocks = vi.hoisted(() => ({
  userId: "claim-test-a",
  checkout: vi.fn(),
  payment: vi.fn(),
}));
vi.mock("~/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () => ({
        user: { id: mocks.userId, email: "qa@example.com" },
      }),
    },
  },
}));
vi.mock("~/server/dodo", () => ({
  createDodoCheckout: mocks.checkout,
  dodo: () => ({ payments: { retrieve: mocks.payment } }),
}));

const database = process.env.LAUNCH_TEST_DATABASE;
const users = ["claim-test-a", "claim-test-b"];

describe.skipIf(!database)("launch website claims", () => {
  let db: typeof Db;
  let POST: typeof LaunchPost;
  let handleDodoEvent: typeof HandleDodoEvent;
  let logo: string;
  const sites: string[] = [];

  const site = () => {
    const website = "https://" + randomUUID() + ".example/";
    sites.push(website);
    return website;
  };
  const launch = (website: string, user: string, plan = "Free") => {
    mocks.userId = user;
    return POST(
      new Request("http://localhost/api/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          website,
          name: "Claim Test",
          tagline: "Sample product",
          logo,
          gallery: [],
          details: { category: "Productivity" },
          plan,
          homepageAd: false,
        }),
      }),
    );
  };

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    vi.stubEnv("DODO_PAYMENTS_API_KEY", "test-key");
    vi.stubEnv("DODO_PAYMENTS_WEBHOOK_KEY", "test-webhook-key");
    vi.stubEnv("DODO_LAUNCH_PREMIUM_ID", "prod_premium");
    ({ db } = await import("~/server/db"));
    ({ POST } = await import("~/app/api/launch/route"));
    ({ handleDodoEvent } = await import("~/server/dodo-events"));
    logo =
      "data:image/webp;base64," +
      (await sharp("public/favicon.png").webp().toBuffer()).toString("base64");
  });
  afterAll(async () => {
    await db.catalogListing.deleteMany({ where: { website: { in: sites } } });
    await db.productLaunch.deleteMany({ where: { userId: { in: users } } });
    vi.unstubAllEnvs();
  });

  it("lets only one of two simultaneous free launches through", async () => {
    const website = site();
    const results = await Promise.all([
      launch(website, "claim-test-a"),
      launch(website, "claim-test-b"),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db.productLaunch.count({ where: { website } })).toBe(1);
  });

  it("treats www, http, query, fragment and case variants as the same site", async () => {
    const website = site();
    expect((await launch(website, "claim-test-a")).status).toBe(200);
    const host = new URL(website).hostname;
    for (const variant of [
      `http://www.${host.toUpperCase()}/?ref=producthunt#top`,
      `https://www.${host}`,
      `${host}//`,
    ]) {
      const response = await launch(variant, "claim-test-b");
      expect(response.status, variant).toBe(409);
    }
    // A different page of the site is a different product.
    const other = await launch(`https://${host}/tools`, "claim-test-b");
    expect(other.status).toBe(200);
    sites.push(`https://${host}/tools`);
  });

  it("computes the same site key in the database as in the app", async () => {
    const { siteKey } = await import("~/lib/site-key");
    const samples = [
      "https://www.Example.COM/Path/?q=1#x",
      "http://example.com/",
      "https://sub.example.com:8080/a//",
      "https://example.com/a?b#c/",
    ];
    const rows = await db.$queryRaw<{ key: string }[]>`
      SELECT regexp_replace(lower(regexp_replace(regexp_replace(regexp_replace(w, '^https?://', '', 'i'), '[?#].*$', ''), '/+$', '')), '^www\.', '') AS key
      FROM unnest(${samples}::text[]) WITH ORDINALITY AS t(w, n) ORDER BY n`;
    expect(rows.map((row) => row.key)).toEqual(samples.map(siteKey));
    const stored = await db.productLaunch.create({
      data: {
        website: samples[0]!,
        userId: "claim-test-a",
        name: "Key",
        tagline: "Key",
        details: {},
        logo,
        gallery: [],
        plan: "Free",
        total: 0,
      },
      select: { siteKey: true },
    });
    expect(stored.siteKey).toBe("example.com/path");
  });

  it("lets only one of two simultaneous paid launches reserve a website", async () => {
    const website = site();
    mocks.checkout.mockImplementation(async () => ({
      checkout_url: "https://test.checkout.dodopayments.com/x",
      session_id: "cs_" + randomUUID(),
    }));
    const results = await Promise.all([
      launch(website, "claim-test-a", "Premium"),
      launch(website, "claim-test-b", "Premium"),
    ]);
    mocks.checkout.mockReset();
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db.productLaunch.count({ where: { website } })).toBe(1);
  });

  it("blocks another person while a paid checkout is open, not its owner", async () => {
    const website = site();
    mocks.checkout.mockResolvedValueOnce({
      checkout_url: "https://test.checkout.dodopayments.com/x",
      session_id: "cs_" + randomUUID(),
    });
    expect((await launch(website, "claim-test-a", "Premium")).status).toBe(200);
    const other = await launch(website, "claim-test-b");
    expect(other.status).toBe(409);
    expect((await other.json()).error).toMatch(/already launching/);
    // The owner can still finish (e.g. retry as a free launch).
    expect((await launch(website, "claim-test-a")).status).toBe(200);
  });

  it("releases the reservation after the window passes", async () => {
    const website = site();
    await db.productLaunch.create({
      data: {
        website,
        userId: "claim-test-a",
        name: "Old",
        tagline: "Old",
        details: {},
        logo,
        gallery: [],
        plan: "Premium",
        total: 39,
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      },
    });
    expect((await launch(website, "claim-test-b")).status).toBe(200);
  });

  it("marks a failed checkout so it doesn't hold the website", async () => {
    const website = site();
    mocks.checkout.mockRejectedValueOnce(new Error("Dodo is down"));
    expect((await launch(website, "claim-test-a", "Premium")).status).toBe(502);
    const row = await db.productLaunch.findFirstOrThrow({
      where: { website },
    });
    expect(row.issue).toBe("checkout_failed");
    expect((await launch(website, "claim-test-b")).status).toBe(200);
  });

  it("flags a paid launch for refund if the website was listed meanwhile", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const website = site();
    const checkoutId = "cs_" + randomUUID();
    mocks.checkout.mockResolvedValueOnce({
      checkout_url: "https://test.checkout.dodopayments.com/x",
      session_id: checkoutId,
    });
    expect((await launch(website, "claim-test-a", "Premium")).status).toBe(200);
    const paid = await db.productLaunch.findFirstOrThrow({
      where: { website, checkoutId },
    });
    // Another person publishes once the reservation has lapsed.
    await db.productLaunch.update({
      where: { id: paid.id },
      data: { createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) },
    });
    expect((await launch(website, "claim-test-b")).status).toBe(200);

    const metadata = { launch_id: paid.id, user_id: "claim-test-a" };
    mocks.payment.mockResolvedValue({
      status: "succeeded",
      payment_id: "pay_1",
      subscription_id: null,
      checkout_session_id: checkoutId,
      metadata,
    });
    const event = {
      type: "payment.succeeded",
      data: { payment_id: "pay_1", metadata },
    };
    await expect(
      handleDodoEvent(event, "evt_" + randomUUID()),
    ).resolves.toBeUndefined();
    const flagged = await db.productLaunch.findUniqueOrThrow({
      where: { id: paid.id },
    });
    expect(flagged).toMatchObject({
      published: false,
      issue: "duplicate_after_payment",
    });
    // A redelivery is acknowledged without trying again.
    await expect(
      handleDodoEvent(event, "evt_" + randomUUID()),
    ).resolves.toBeUndefined();
  });
});
