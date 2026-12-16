import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Engagement from "~/server/engagement";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("upvotes and comments", () => {
  let db: typeof Db;
  let engagement: typeof Engagement;
  const run = randomUUID().slice(0, 8);
  const maker = "eng-maker-" + run;
  const fan = "eng-fan-" + run;
  const other = "eng-other-" + run;
  const users = [maker, fan, other];
  let productId = "";
  let hiddenId = "";

  async function listing() {
    return db.catalogListing.findUniqueOrThrow({
      where: { slug: productId },
      select: { score: true, comments: true },
    });
  }

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    engagement = await import("~/server/engagement");
    await db.user.createMany({
      data: users.map((id) => ({ id, email: id + "@example.invalid" })),
    });
    const base = {
      userId: maker,
      name: "Engagement Test",
      tagline: "Test",
      details: {},
      logo: "data:image/webp;base64,AAAA",
      gallery: [],
      plan: "Free",
      total: 0,
    };
    const product = await db.productLaunch.create({
      data: {
        ...base,
        website: `https://${run}.example/`,
        published: true,
      },
    });
    productId = product.id;
    await db.catalogListing.create({
      data: {
        slug: productId,
        kind: "product",
        name: "Engagement Test",
        website: product.website,
        description: "Test",
        category: "Other",
        icon: product.logo,
        tone: "orange",
        score: 0,
        launchedAt: new Date(),
      },
    });
    hiddenId = (
      await db.productLaunch.create({
        data: { ...base, website: `https://hidden-${run}.example/` },
      })
    ).id;
  });

  afterAll(async () => {
    await db.catalogListing.deleteMany({ where: { slug: productId } });
    await db.productLaunch.deleteMany({ where: { userId: maker } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    vi.unstubAllEnvs();
  });

  it("counts one vote per person, however often or fast they click", async () => {
    await Promise.all(
      Array.from({ length: 5 }, () => engagement.setVote(productId, fan, true)),
    );
    expect(await engagement.setVote(productId, other, true)).toEqual({
      voted: true,
      score: 2,
    });
    expect((await listing()).score).toBe(2);
    expect(await db.productVote.count({ where: { productId } })).toBe(2);
    expect(
      await engagement.votedProductIds(fan, [productId, hiddenId]),
    ).toEqual([productId]);
  });

  it("removes a vote once, and never goes below the real count", async () => {
    await Promise.all(
      Array.from({ length: 3 }, () =>
        engagement.setVote(productId, other, false),
      ),
    );
    expect((await listing()).score).toBe(1);
    expect(await engagement.setVote(productId, other, false)).toEqual({
      voted: false,
      score: 1,
    });
  });

  it("refuses votes and comments on a launch that isn't public", async () => {
    expect(await engagement.setVote(hiddenId, fan, true)).toBeNull();
    expect(await engagement.addComment(hiddenId, fan, "Hi")).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await engagement.setVote("missing", fan, true)).toBeNull();
  });

  it("adds comments, and lets only the author or maker delete them", async () => {
    const first = await engagement.addComment(productId, fan, "Great tool!");
    const second = await engagement.addComment(productId, other, "Spam");
    if (!first.ok || !second.ok) throw new Error("comment failed");
    expect((await listing()).comments).toBe(2);

    expect(
      await engagement.deleteComment(productId, first.comment.id, other),
    ).toBe("forbidden");
    expect(
      await engagement.deleteComment(productId, second.comment.id, maker),
    ).toBe("deleted");
    expect(
      await engagement.deleteComment(productId, first.comment.id, fan),
    ).toBe("deleted");
    expect(
      await engagement.deleteComment(productId, first.comment.id, fan),
    ).toBe("not_found");
    expect((await listing()).comments).toBe(0);
  });

  it("limits a person to 5 comments in 10 minutes", async () => {
    for (let i = 0; i < 5; i++)
      expect((await engagement.addComment(productId, other, "c" + i)).ok).toBe(
        true,
      );
    expect(await engagement.addComment(productId, other, "one more")).toEqual({
      ok: false,
      reason: "rate_limited",
    });
    expect((await engagement.addComment(productId, fan, "still ok")).ok).toBe(
      true,
    );
  });

  it("threads replies one level deep and deletes them with their parent", async () => {
    const top = await engagement.addComment(
      productId,
      maker,
      "Ask me anything",
    );
    if (!top.ok) throw new Error("comment failed");
    const reply = await engagement.addComment(
      productId,
      fan,
      "Q1",
      top.comment.id,
    );
    if (!reply.ok) throw new Error("reply failed");
    expect(reply.comment.parentId).toBe(top.comment.id);
    // A reply to a reply joins the same thread.
    const nested = await engagement.addComment(
      productId,
      maker,
      "A1",
      reply.comment.id,
    );
    if (!nested.ok) throw new Error("nested reply failed");
    expect(nested.comment.parentId).toBe(top.comment.id);
    expect(await engagement.addComment(productId, fan, "x", "missing")).toEqual(
      { ok: false, reason: "parent_not_found" },
    );
    const before = (await listing()).comments;
    expect(
      await engagement.deleteComment(productId, top.comment.id, maker),
    ).toBe("deleted");
    expect((await listing()).comments).toBe(before - 3);
    expect(
      await db.productComment.count({
        where: { id: { in: [reply.comment.id, nested.comment.id] } },
      }),
    ).toBe(0);
  });

  it("notifies the maker and the person replied to, never yourself", async () => {
    await db.notification.deleteMany({ where: { productId } });
    const notices = (userId: string) =>
      db.notification.findMany({
        where: { userId, productId },
        select: { type: true, actorId: true },
        orderBy: { createdAt: "asc" },
      });
    // Maker commenting on their own launch: nobody is notified.
    const own = await engagement.addComment(productId, maker, "Launch day!");
    if (!own.ok) throw new Error("comment failed");
    expect(await db.notification.count({ where: { productId } })).toBe(0);
    // Fan replies to the maker: the maker gets one "reply", not two notices.
    await engagement.addComment(productId, fan, "Congrats", own.comment.id);
    expect(await notices(maker)).toEqual([{ type: "reply", actorId: fan }]);
    // A third person replies to the fan: the fan gets "reply", the maker "comment".
    const third = "eng-third-" + run;
    await db.user.create({
      data: { id: third, email: third + "@example.invalid" },
    });
    const fanComment = await engagement.addComment(productId, fan, "Love it");
    if (!fanComment.ok) throw new Error("comment failed");
    await engagement.addComment(
      productId,
      third,
      "Same",
      fanComment.comment.id,
    );
    expect(await notices(fan)).toEqual([{ type: "reply", actorId: third }]);
    expect((await notices(maker)).map((n) => n.type)).toEqual([
      "reply",
      "comment",
      "comment",
    ]);
    await db.user.delete({ where: { id: third } });
  });

  it("tells the maker about an upvote once, and withdraws it if unread", async () => {
    await db.notification.deleteMany({ where: { productId } });
    const upvotes = () =>
      db.notification.count({ where: { productId, type: "upvote" } });
    await engagement.setVote(productId, fan, false);
    for (let i = 0; i < 3; i++) {
      await engagement.setVote(productId, fan, true);
      await engagement.setVote(productId, fan, true);
    }
    expect(await upvotes()).toBe(1);
    await engagement.setVote(productId, fan, false);
    expect(await upvotes()).toBe(0);
    await engagement.setVote(productId, fan, true);
    await engagement.markNotificationsRead(maker);
    await engagement.setVote(productId, fan, false);
    await engagement.setVote(productId, fan, true);
    expect(await upvotes()).toBe(1);
    // The maker's own upvote never notifies them.
    await engagement.setVote(productId, maker, true);
    expect(await upvotes()).toBe(1);
  });

  it("lists notifications with names, never emails, and marks them read", async () => {
    await engagement.addComment(productId, fan, "Ping for the list");
    const feed = await engagement.listNotifications(maker);
    expect(feed.unread).toBeGreaterThan(0);
    expect(feed.items[0]).toMatchObject({
      type: "comment",
      read: false,
      product: { id: productId, name: "Engagement Test" },
      excerpt: "Ping for the list",
    });
    expect(JSON.stringify(feed)).not.toContain("@example.invalid");
    expect(await engagement.listNotifications(fan)).toMatchObject({
      unread: 0,
    });
    await engagement.markNotificationsRead(maker);
    expect((await engagement.listNotifications(maker)).unread).toBe(0);
  });

  it("removes a deleted user's votes and comments", async () => {
    const before = await db.productComment.count({ where: { productId } });
    await db.user.delete({ where: { id: other } });
    expect(await db.productComment.count({ where: { productId } })).toBe(
      before - 5,
    );
    expect(await db.productVote.count({ where: { userId: other } })).toBe(0);
  });
});
