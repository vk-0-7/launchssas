import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Engagement from "~/server/engagement";
import type * as Notifications from "~/server/email-notifications";

const database = process.env.LAUNCH_TEST_DATABASE;
const sendEmail = vi.fn();
vi.mock("~/server/email", () => ({
  notificationSender: () => "GetLaunched <hello@getlaunched.online>",
  sendEmail,
}));

describe.skipIf(!database)("notification emails", () => {
  let db: typeof Db;
  let engagement: typeof Engagement;
  let notifications: typeof Notifications;
  const run = randomUUID().slice(0, 8);
  const maker = "mail-maker-" + run;
  const fans = Array.from({ length: 12 }, (_, i) => `mail-fan${i}-${run}`);
  const users = [maker, ...fans];
  const products: string[] = [];
  let productId = "";

  /** Emails sent to this test's maker (other test files share the outbox). */
  function sent() {
    return sendEmail.mock.calls
      .map(
        ([email]) =>
          email as {
            subject: string;
            html: string;
            to: string;
            headers: { Name: string; Value: string }[];
          },
      )
      .filter((email) => email.to === maker + "@example.com");
  }

  async function emails() {
    return db.emailNotification.findMany({
      where: { productId },
      orderBy: { createdAt: "asc" },
      select: { kind: true, dedupeKey: true, status: true, error: true },
    });
  }

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://getlaunched.test");
    ({ db } = await import("~/server/db"));
    engagement = await import("~/server/engagement");
    notifications = await import("~/server/email-notifications");
    // Other tests share this database; start from an empty outbox.
    await db.emailNotification.deleteMany({ where: { status: "pending" } });
    await db.user.createMany({
      data: users.map((id) => ({ id, email: id + "@example.com", name: id })),
    });
    for (const [index, name] of [
      "Alpha",
      "Bravo",
      "Charlie",
      "Delta",
      "Echo",
    ].entries()) {
      const id = `mailprod${index}${run}`;
      products.push(id);
      await db.productLaunch.create({
        data: {
          id,
          userId: maker,
          website: `https://${id}.example`,
          name: name + run,
          tagline: "Testing",
          details: {},
          logo: "data:image/webp;base64,AAAA",
          gallery: [],
          plan: "Free",
          total: 0,
          published: true,
        },
      });
      await db.catalogListing.create({
        data: {
          slug: id,
          kind: "product",
          name: name + run,
          website: `https://${id}.example`,
          description: "Testing",
          category: "Other",
          icon: "",
          tone: "orange",
          // Echo starts with 3 votes so it leads; the others have 1 each.
          score: index === 4 ? 3 : 1,
          launchedAt: new Date(),
        },
      });
    }
    productId = products[3]!;
  });

  afterAll(async () => {
    await db.productLaunch.deleteMany({ where: { id: { in: products } } });
    await db.catalogListing.deleteMany({ where: { slug: { in: products } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  it("counts milestones only when a vote lands on (or just past) one", () => {
    const { reachedMilestone } = notifications;
    expect(reachedMilestone(0)).toBeNull();
    expect(reachedMilestone(1)).toBe(1);
    expect(reachedMilestone(2)).toBeNull();
    expect(reachedMilestone(10)).toBe(10);
    expect(reachedMilestone(54)).toBe(50);
    expect(reachedMilestone(55)).toBeNull();
    expect(reachedMilestone(109)).toBe(100);
    expect(reachedMilestone(1000)).toBe(1000);
  });

  it("queues rank emails as a product climbs, never twice", async () => {
    // Delta: 1 → 2 votes puts it 2nd of 5 this week (top 3).
    await engagement.setVote(productId, fans[0]!, true);
    expect(await emails()).toEqual([
      expect.objectContaining({
        kind: "rank",
        dedupeKey: `rank:${productId}:top3`,
        status: "pending",
      }),
    ]);
    // 4 votes takes it past Echo (3) to #1; top 3 isn't sent again.
    await engagement.setVote(productId, fans[1]!, true);
    await engagement.setVote(productId, fans[2]!, true);
    const keys = (await emails()).map((row) => row.dedupeKey);
    expect(keys).toEqual([`rank:${productId}:top3`, `rank:${productId}:1`]);
    // Unvote and vote again: still one #1 email.
    await engagement.setVote(productId, fans[2]!, false);
    await engagement.setVote(productId, fans[2]!, true);
    expect(await emails()).toHaveLength(2);
  });

  it("emails the maker at milestones but not for their own vote", async () => {
    await db.catalogListing.update({
      where: { slug: productId },
      data: { score: 8 },
    });
    await engagement.setVote(productId, maker, true); // 9, the maker's own
    await engagement.setVote(productId, fans[3]!, true); // 10
    await engagement.setVote(productId, fans[4]!, true); // 11
    const milestones = (await emails()).filter(
      (row) => row.kind === "milestone",
    );
    expect(milestones.map((row) => row.dedupeKey)).toEqual([
      `milestone:${productId}:10`,
    ]);
  });

  it("emails the maker about other people's comments only", async () => {
    await engagement.addComment(productId, maker, "Thanks for the support!");
    const result = await engagement.addComment(
      productId,
      fans[5]!,
      "Love <b>this</b>",
    );
    expect(result.ok).toBe(true);
    const comments = (await emails()).filter((row) => row.kind === "comment");
    expect(comments).toHaveLength(1);
  });

  it("sends everything queued with the right headers, once", async () => {
    sendEmail.mockResolvedValue("message-id");
    await notifications.deliverPendingEmails();
    const rows = await emails();
    expect(rows.filter((row) => row.status === "sent")).toHaveLength(4);
    expect(sent()).toHaveLength(4);
    const comment = sent().find((email) =>
      email.subject.includes("commented on"),
    )!;
    expect(comment.to).toBe(maker + "@example.com");
    expect(comment.html).toContain("Love &lt;b&gt;this&lt;/b&gt;");
    expect(comment.html).toContain(
      "https://getlaunched.test/api/products/" + productId + "/logo",
    );
    const unsubscribe = comment.headers.find(
      (h) => h.Name === "List-Unsubscribe",
    )!.Value;
    expect(unsubscribe).toMatch(
      /^<https:\/\/getlaunched\.test\/api\/email\/unsubscribe\?u=.+&s=comments&t=.+>$/,
    );
    expect(comment.headers).toContainEqual({
      Name: "List-Unsubscribe-Post",
      Value: "List-Unsubscribe=One-Click",
    });
    // Nothing is sent twice.
    sendEmail.mockClear();
    await notifications.deliverPendingEmails();
    expect(sent()).toHaveLength(0);
  });

  it("respects unsubscribes and retries failed sends", async () => {
    const query = new URLSearchParams(
      notifications.unsubscribeQuery(maker, "comments"),
    );
    expect(
      notifications.verifyUnsubscribeToken(maker, "comments", query.get("t")!),
    ).toBe(true);
    expect(
      notifications.verifyUnsubscribeToken(
        maker,
        "milestones",
        query.get("t")!,
      ),
    ).toBe(false);
    expect(
      notifications.verifyUnsubscribeToken(
        fans[0]!,
        "comments",
        query.get("t")!,
      ),
    ).toBe(false);
    await notifications.setEmailPreferences(maker, { comments: false });
    await engagement.addComment(productId, fans[6]!, "Muted");
    sendEmail.mockClear();
    await notifications.deliverPendingEmails();
    expect(sent()).toHaveLength(0);
    expect((await emails()).at(-1)).toMatchObject({
      status: "skipped",
      error: "opted_out",
    });

    await notifications.setEmailPreferences(maker, { comments: true });
    await engagement.addComment(productId, fans[7]!, "Flaky");
    sendEmail.mockImplementation((email: { to: string }) =>
      email.to === maker + "@example.com"
        ? Promise.reject(new Error("Throttling"))
        : Promise.resolve("message-id"),
    );
    await notifications.deliverPendingEmails();
    expect((await emails()).at(-1)).toMatchObject({
      status: "failed",
      error: "Throttling",
    });
    sendEmail.mockResolvedValue("message-id");
    await notifications.deliverPendingEmails();
    expect((await emails()).at(-1)).toMatchObject({
      status: "sent",
      error: null,
    });
  });

  it("picks up a send that crashed half way, but not one still running", async () => {
    sendEmail.mockClear();
    sendEmail.mockResolvedValue("message-id");
    const stuck = await db.emailNotification.create({
      data: {
        userId: maker,
        productId,
        kind: "milestone",
        payload: { count: 500 },
        status: "sending",
        attempts: 1,
        claimedAt: new Date(Date.now() - 11 * 60 * 1000),
      },
    });
    const running = await db.emailNotification.create({
      data: {
        userId: maker,
        productId,
        kind: "milestone",
        payload: { count: 1000 },
        status: "sending",
        attempts: 1,
        claimedAt: new Date(),
      },
    });
    await notifications.deliverPendingEmails();
    expect(
      await db.emailNotification.findUniqueOrThrow({ where: { id: stuck.id } }),
    ).toMatchObject({ status: "sent", attempts: 2 });
    expect(
      await db.emailNotification.findUniqueOrThrow({
        where: { id: running.id },
      }),
    ).toMatchObject({ status: "sending", attempts: 1 });
    expect(sent().map((email) => email.subject)).toEqual([
      expect.stringContaining("500 upvotes"),
    ]);
  });

  it("sends service emails without an opt-out, even to people without an account", async () => {
    await notifications.setEmailPreferences(maker, {
      comments: false,
      milestones: false,
    });
    sendEmail.mockClear();
    await db.emailNotification.create({
      data: {
        userId: maker,
        productId,
        kind: "launch_status",
        payload: { event: "hidden", note: "Broken <site>" },
      },
    });
    const requester = `req-${run}@example.com`;
    await db.emailNotification.create({
      data: {
        toEmail: requester,
        kind: "directory_request",
        payload: {
          status: "done",
          productName: "NoteFlow",
          website: "https://noteflow.example/",
          note: "Listed on 40 directories",
        },
      },
    });
    await notifications.deliverPendingEmails();
    const calls = sendEmail.mock.calls.map(
      ([email]) =>
        email as {
          to: string;
          subject: string;
          html: string;
          text: string;
          headers: unknown[];
        },
    );
    const hidden = calls.find((email) => email.to === maker + "@example.com")!;
    expect(hidden.subject).toContain("was taken down");
    expect(hidden.html).toContain("Broken &lt;site&gt;");
    expect(hidden.html).not.toContain("Unsubscribe");
    expect(hidden.headers).toEqual([]);
    const directory = calls.find((email) => email.to === requester)!;
    expect(directory.subject).toBe(
      "NoteFlow has been submitted to directories",
    );
    expect(directory.text).toContain("Listed on 40 directories");
    await db.emailNotification.deleteMany({ where: { toEmail: requester } });
  });

  it("queues last week's winners for everyone once, and sends them", async () => {
    // A Monday far from real data, with two launches in the week before.
    const now = Date.UTC(2031, 0, 6, 9);
    const week = Date.UTC(2030, 11, 30);
    const winners = [`digesta${run}`, `digestb${run}`];
    for (const [index, id] of winners.entries()) {
      await db.productLaunch.create({
        data: {
          id,
          userId: maker,
          website: `https://${id}.example`,
          name: `Digest ${index} ${run}`,
          tagline: "Winner",
          details: {},
          logo: "",
          gallery: [],
          plan: "Free",
          total: 0,
          published: true,
        },
      });
      await db.catalogListing.create({
        data: {
          slug: id,
          kind: "product",
          name: id,
          website: `https://${id}.example`,
          description: "Winner",
          category: "Other",
          icon: "",
          tone: "orange",
          score: 10 - index,
          launchedAt: new Date(week + 86400000),
        },
      });
    }
    products.push(...winners);
    await notifications.setEmailPreferences(fans[0]!, { digest: false });

    const first = await notifications.queueWeeklyDigest(now);
    expect(first.queued).toBeGreaterThan(0);
    // Users that other test files create meanwhile get theirs; nobody that
    // already has one gets a second.
    const again = await notifications.queueWeeklyDigest(now);
    expect(again.queued).toBeLessThan(first.queued);
    expect(
      await db.emailNotification.count({
        where: { dedupeKey: `digest:${week}:${maker}` },
      }),
    ).toBe(1);
    expect(
      await notifications.queueWeeklyDigest(now + 4 * 86400000),
    ).toMatchObject({ queued: 0, reason: "late" });
    const mine = await db.emailNotification.findUniqueOrThrow({
      where: { dedupeKey: `digest:${week}:${maker}` },
    });
    expect(mine.payload).toEqual({ week, winners });
    expect(
      await db.emailNotification.count({
        where: { dedupeKey: `digest:${week}:${fans[0]}` },
      }),
    ).toBe(0);

    sendEmail.mockClear();
    sendEmail.mockResolvedValue("message-id");
    await notifications.setEmailPreferences(maker, { digest: true });
    for (let i = 0; i < 40; i++)
      if (!(await notifications.deliverPendingEmails(50)).length) break;
    const digest = sent().find((email) => email.subject.includes("won"))!;
    expect(digest.subject).toBe(
      `Digest 0 ${run} won Week 212 on GetLaunched 🏆`,
    );
    expect(digest.html).toContain(`Digest 1 ${run}`);
    expect(digest.html).toContain("?week=2030-12-30");
    expect(
      digest.headers.find((h) => h.Name === "List-Unsubscribe")!.Value,
    ).toContain("s=digest");
    await db.emailNotification.deleteMany({
      where: { dedupeKey: { startsWith: `digest:${week}:` } },
    });
    await db.catalogListing.deleteMany({ where: { slug: { in: winners } } });
  });
});
