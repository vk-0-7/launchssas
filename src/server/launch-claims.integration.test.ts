import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { exclusive } from "~/test/exclusive";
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
  dodo: () => ({
    payments: { retrieve: mocks.payment },
    refunds: {
      create: async () => ({ refund_id: "ref", status: "succeeded" }),
    },
  }),
}));

const database = process.env.LAUNCH_TEST_DATABASE;
const users = ["claim-test-a", "claim-test-b"];

describe.skipIf(!database)("launch website claims", () => {
  let release: (() => Promise<void>) | undefined;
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
  const launch = (
    website: string,
    user: string,
    plan = "Free",
    description = "",
  ) => {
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
          details: { category: "Productivity", description },
          plan,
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
    vi.stubEnv("DODO_LAUNCH_BUNDLE_ID", "prod_bundle");
    // Both this file and the other one use the submission site list.
    release = await exclusive("submission-sites");
    ({ db } = await import("~/server/db"));
    ({ POST } = await import("~/app/api/launch/route"));
    ({ handleDodoEvent } = await import("~/server/dodo-events"));
    await db.user.createMany({
      data: users.map((id) => ({ id, email: id + "@example.com" })),
    });
    logo =
      "data:image/webp;base64," +
      (await sharp("public/favicon.png").webp().toBuffer()).toString("base64");
  });
  afterAll(async () => {
    await db.catalogListing.deleteMany({ where: { website: { in: sites } } });
    await db.productLaunch.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    vi.unstubAllEnvs();
    await release?.();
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
        total: 499,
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

  it("sells a $99 bundle that publishes, queues 250 directories and refunds both", async () => {
    const website = site();
    const about = "Helps founders launch their websites quickly.";
    const short = await launch(website, "claim-test-a", "Bundle", "Too short");
    expect(short.status).toBe(400);

    const checkoutId = "cs_" + randomUUID();
    mocks.checkout.mockReset().mockResolvedValueOnce({
      checkout_url: "https://test.checkout.dodopayments.com/x",
      session_id: checkoutId,
    });
    const response = await launch(website, "claim-test-a", "Bundle", about);
    expect(response.status).toBe(200);
    expect(mocks.checkout).toHaveBeenCalledWith(
      expect.objectContaining({ productId: "prod_bundle", priceCents: 9900 }),
    );
    const row = await db.productLaunch.findUniqueOrThrow({
      where: { checkoutId },
    });
    expect(row).toMatchObject({ total: 9900, published: false });
    const order = () =>
      db.directoryOrder.findUniqueOrThrow({
        where: { checkoutId },
        include: { tasks: true },
      });
    expect(await order()).toMatchObject({
      status: "pending_payment",
      directoryLimit: 250,
      tasks: [],
    });

    const metadata = { launch_id: row.id, user_id: "claim-test-a" };
    mocks.payment.mockResolvedValue({
      status: "succeeded",
      payment_id: "pay_bundle",
      subscription_id: null,
      checkout_session_id: checkoutId,
      metadata,
    });
    const event = {
      type: "payment.succeeded",
      data: { payment_id: "pay_bundle", metadata },
    };
    // Delivered twice: the second must not add anything.
    await handleDodoEvent(event, "evt_" + randomUUID());
    await handleDodoEvent(event, "evt_" + randomUUID());
    const paid = await order();
    expect(paid.status).toBe("paid");
    expect(paid.tasks).toHaveLength(250);

    const admin = await import("~/server/admin");
    await db.productLaunch.update({
      where: { id: row.id },
      data: { published: false, issue: "removed_by_admin" },
    });
    expect(await admin.refundLaunch("claim-test-b", row.id, "")).toMatchObject({
      ok: true,
    });
    const refunded = await order();
    expect(refunded.status).toBe("refunded");
    expect(refunded.tasks.every((task) => task.status === "skipped")).toBe(
      true,
    );
  }, 30_000);

  it("won't sell a bundle for a website whose directories are already ordered", async () => {
    const website = site();
    const about = "Helps founders launch their websites quickly.";
    await db.directoryOrder.create({
      data: {
        userId: "claim-test-a",
        website,
        name: "Paid",
        tagline: "Paid",
        description: about,
        category: "Other",
        logo,
        details: {},
        status: "paid",
        priceCents: 4900,
      },
    });
    mocks.checkout.mockReset();
    expect(
      (await launch(website, "claim-test-a", "Bundle", about)).status,
    ).toBe(409);
    expect(mocks.checkout).not.toHaveBeenCalled();
    // The website is free again for another plan.
    expect((await launch(website, "claim-test-a")).status).toBe(200);
  });
});
