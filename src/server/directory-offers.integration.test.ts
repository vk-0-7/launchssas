import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Offers from "~/server/directory-offers";
import type * as Notifications from "~/server/email-notifications";

const database = process.env.LAUNCH_TEST_DATABASE;
const sendEmail = vi.fn();
vi.mock("~/server/email", () => ({
  notificationSender: () => "GetLaunched <hello@getlaunched.online>",
  sendEmail,
}));

const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!database)("directory offer emails", () => {
  let db: typeof Db;
  let offers: typeof Offers;
  let notifications: typeof Notifications;
  const run = randomUUID().slice(0, 8);
  const started = new Date();
  const now = Date.now();
  const id = (name: string) => `offer-${name}-${run}`;
  // fresh: launched 2 days ago. old: 5 days ago. today: hours ago.
  // customer and bundle bought directories. free: free order finished
  // 2 days ago. both: a fresh launch and a finished free order.
  const users = [
    "fresh",
    "old",
    "today",
    "customer",
    "bundle",
    "free",
    "both",
    "optout",
  ].map(id);

  async function launch(
    user: string,
    ago: number,
    plan = "Free",
    extra: { paymentId?: string } = {},
  ) {
    const productId = `${user}-launch`;
    await db.productLaunch.create({
      data: {
        id: productId,
        userId: user,
        website: `https://${user}.example`,
        name: `Name<${user}>`,
        tagline: "Testing",
        details: {},
        logo: "data:image/webp;base64,AAAA",
        gallery: [],
        plan,
        total: 0,
        published: true,
        ...extra,
      },
    });
    await db.catalogListing.create({
      data: {
        slug: productId,
        kind: "product",
        name: user,
        website: `https://${user}.example`,
        description: "Testing",
        category: "SaaS",
        icon: "",
        tone: "",
        score: 0,
        launchedAt: new Date(now - ago),
      },
    });
    return productId;
  }

  async function order(
    user: string,
    priceCents: number,
    completedAgo: number | null,
    listed: string[],
  ) {
    const created = await db.directoryOrder.create({
      data: {
        userId: user,
        website: `https://${user}.example`,
        name: `Name<${user}>`,
        tagline: "Testing",
        description: "Testing",
        category: "SaaS",
        logo: "data:image/webp;base64,AAAA",
        details: {},
        status: "paid",
        priceCents,
        directoryLimit: priceCents ? 250 : 20,
        paidAt: new Date(now - (completedAgo ?? 0) - 4 * DAY),
        completedAt:
          completedAgo === null ? null : new Date(now - completedAgo),
      },
    });
    await db.directoryTask.createMany({
      data: listed.map((siteDomain, index) => ({
        orderId: created.id,
        siteDomain,
        status: index === 0 ? "live" : "submitted",
      })),
    });
    return created.id;
  }

  async function offerRows() {
    return db.emailNotification.findMany({
      where: { kind: "directory_offer", userId: { in: users } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        userId: true,
        dedupeKey: true,
        status: true,
        error: true,
        payload: true,
      },
    });
  }

  let freeOrder = "";
  let bothOrder = "";

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://getlaunched.test");
    ({ db } = await import("~/server/db"));
    offers = await import("~/server/directory-offers");
    notifications = await import("~/server/email-notifications");
    await db.user.createMany({
      data: users.map((user) => ({
        id: user,
        email: user + "@example.com",
        name: user,
      })),
    });
    await launch(id("fresh"), 2 * DAY);
    await launch(id("old"), 5 * DAY);
    await launch(id("today"), 3 * 60 * 60 * 1000);
    await launch(id("customer"), 2 * DAY);
    await launch(id("bundle"), 2 * DAY, "Bundle", { paymentId: "pay_" + run });
    await launch(id("both"), 2 * DAY);
    await launch(id("optout"), 2 * DAY);
    // The customer's finished paid order is also the "recent order" proof.
    await order(id("customer"), 9900, 0, [
      "manytools.com",
      "sitesee.co",
      "infrabase.ai",
    ]);
    freeOrder = await order(id("free"), 0, 2 * DAY, [
      "manytools.com",
      "nextool.ai",
    ]);
    bothOrder = await order(id("both"), 0, 2 * DAY, ["sitesee.co"]);
    await db.emailPreference.create({
      data: { userId: id("optout"), offers: false },
    });
  });

  afterAll(async () => {
    if (!db) return;
    // Offers queued for other test files' makers by the shared queries.
    await db.emailNotification.deleteMany({
      where: { kind: "directory_offer", createdAt: { gte: started } },
    });
    await db.catalogListing.deleteMany({
      where: { slug: { in: users.map((user) => `${user}-launch`) } },
    });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  it("offers a day after a launch or a free order, once, to the right people", async () => {
    await offers.queueDirectoryOffers(now);
    const rows = await offerRows();
    const byUser = new Map(rows.map((row) => [row.userId, row]));
    expect(byUser.get(id("fresh"))).toMatchObject({
      dedupeKey: `directory_offer:launch:${id("fresh")}`,
      payload: { trigger: "launch" },
    });
    expect(byUser.get(id("free"))).toMatchObject({
      payload: { trigger: "free_done", orderId: freeOrder },
    });
    // Too long ago, too soon, already bought, bundle, turned off.
    for (const user of ["old", "today", "customer", "bundle", "optout"])
      expect(byUser.has(id(user))).toBe(false);
    // A launch and a free order the same day: one email, not two.
    expect(rows.filter((row) => row.userId === id("both"))).toHaveLength(1);
    // Running again queues nothing new.
    await offers.queueDirectoryOffers(now + 60_000);
    expect(await offerRows()).toHaveLength(rows.length);
  });

  it("keeps two weeks between offers and sends at most two", async () => {
    // Twenty days on, "both" can get its free-order offer.
    expect(await offers.offerBlocker(id("both"), now + 5 * DAY)).toBe(
      "too_soon",
    );
    await db.directoryOrder.update({
      where: { id: bothOrder },
      data: { completedAt: new Date(now + 18 * DAY) },
    });
    await offers.queueDirectoryOffers(now + 20 * DAY);
    const both = (await offerRows()).filter((row) => row.userId === id("both"));
    expect(
      both.map((row) => (row.payload as { trigger: string }).trigger),
    ).toEqual(["launch", "free_done"]);
    expect(await offers.offerBlocker(id("both"), now + 60 * DAY)).toBe("limit");
  });

  it("finds existing makers who never had one", async () => {
    const audience = (await offers.existingMakerAudience(now)).map(
      (maker) => maker.userId,
    );
    expect(audience).toContain(id("old"));
    for (const user of [
      "fresh",
      "free",
      "both",
      "customer",
      "bundle",
      "optout",
    ])
      expect(audience).not.toContain(id(user));
    await offers.queueExistingMakerOffers(now);
    const old = (await offerRows()).find((row) => row.userId === id("old"));
    expect(old).toMatchObject({
      dedupeKey: `directory_offer:existing:${id("old")}`,
      payload: { trigger: "existing" },
    });
    expect(
      (await offers.existingMakerAudience(now)).map((maker) => maker.userId),
    ).not.toContain(id("old"));
  });

  it("sends real numbers with an unsubscribe link, and skips new customers", async () => {
    sendEmail.mockReset();
    sendEmail.mockResolvedValue("message-id");
    // "fresh" buys before the email goes out.
    await order(id("fresh"), 4900, null, []);
    await notifications.deliverPendingEmails(200);
    const rows = await offerRows();
    const status = (user: string) =>
      rows
        .filter((row) => row.userId === id(user))
        .map((row) => [row.status, row.error]);
    expect(status("fresh")).toEqual([["skipped", "already_customer"]]);
    expect(status("free")).toEqual([["sent", null]]);
    expect(status("old")).toEqual([["sent", null]]);
    const emails = sendEmail.mock.calls.map(
      ([email]) =>
        email as {
          to: string;
          subject: string;
          html: string;
          text: string;
          headers: { Name: string; Value: string }[];
        },
    );
    const free = emails.find(
      (email) => email.to === id("free") + "@example.com",
    )!;
    expect(free.subject).toBe(
      `Name<${id("free")}> is in 2 directories. Want 250 more?`,
    );
    expect(free.html).toContain("Name&lt;");
    expect(free.html).toContain("ManyTools");
    expect(free.html).toContain(">Yours<");
    expect(free.html).toContain("3 of 250 directories submitted");
    // Upgrades go through the free order's dashboard; no second free gift.
    expect(free.html).toContain(
      `https://getlaunched.test/dashboard/directories/${freeOrder}`,
    );
    expect(free.html).not.toContain("/free-directories");
    expect(free.headers).toContainEqual({
      Name: "List-Unsubscribe-Post",
      Value: "List-Unsubscribe=One-Click",
    });
    expect(
      free.headers.find((header) => header.Name === "List-Unsubscribe")!.Value,
    ).toContain("s=offers");
    const old = emails.find(
      (email) => email.to === id("old") + "@example.com",
    )!;
    expect(old.subject).toBe(
      `Get Name<${id("old")}> listed in 250 directories`,
    );
    expect(old.html).toContain(">Example<");
    expect(old.html).toContain("/free-directories");
    expect(old.html).toContain(
      "/directories?submit=1&amp;plan=growth&amp;url=https%3A%2F%2F" +
        id("old"),
    );
    expect(old.text).toContain("Unsubscribe from directory offers:");
  });

  it("turns off with the offers setting", async () => {
    expect(
      notifications.verifyUnsubscribeToken(
        id("free"),
        "offers",
        notifications.unsubscribeToken(id("free"), "offers"),
      ),
    ).toBe(true);
    await notifications.setEmailPreferences(id("free"), { offers: false });
    expect(await offers.offerBlocker(id("free"), now + 90 * DAY)).toBe(
      "opted_out",
    );
  });
});
