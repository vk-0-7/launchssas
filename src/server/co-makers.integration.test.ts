import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as CoMakers from "~/server/co-makers";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("co-makers", () => {
  let db: typeof Db;
  let co: typeof CoMakers;
  const run = randomUUID().slice(0, 8);
  const owner = "cm-owner-" + run;
  const mate = "cm-mate-" + run;
  const stranger = "cm-stranger-" + run;
  const product = "cmprod" + run;
  const email = (id: string) => `${id}@example.com`;

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    co = await import("~/server/co-makers");
    await db.user.createMany({
      data: [owner, mate, stranger].map((id) => ({
        id,
        email: email(id),
        name: id,
      })),
    });
    await db.productLaunch.create({
      data: {
        id: product,
        userId: owner,
        name: "Teamwork",
        tagline: "Built together",
        website: `https://${product}.example/`,
        details: {},
        logo: "",
        gallery: [],
        plan: "Free",
        total: 0,
        published: true,
      },
    });
  });

  afterAll(async () => {
    await db?.emailNotification.deleteMany({ where: { productId: product } });
    await db?.productLaunch.deleteMany({ where: { id: product } });
    await db?.user.deleteMany({
      where: { id: { in: [owner, mate, stranger] } },
    });
    await db?.$disconnect();
  });

  it("only the owner invites, never themselves, and once per email", async () => {
    expect(
      await co.inviteCoMaker(stranger, product, email(mate)),
    ).toMatchObject({ ok: false, reason: "not_found" });
    expect(await co.inviteCoMaker(owner, product, email(owner))).toMatchObject({
      ok: false,
      reason: "self",
    });
    expect(await co.inviteCoMaker(owner, product, email(mate))).toEqual({
      ok: true,
    });
    expect(await co.inviteCoMaker(owner, product, email(mate))).toMatchObject({
      ok: false,
      reason: "exists",
    });
    // An email for everyone; a notification for people with an account.
    expect(
      await db.emailNotification.count({
        where: { productId: product, kind: "co_maker_invite" },
      }),
    ).toBe(1);
    expect(
      await db.notification.count({
        where: { productId: product, userId: mate, type: "invite" },
      }),
    ).toBe(1);
  });

  it("counts as a maker only after accepting the invite", async () => {
    const [invite] = await co.myInvites({ id: mate, email: email(mate) });
    expect(invite).toMatchObject({ acceptedAt: null, ownerName: owner });
    expect(await co.isLaunchMaker(product, mate)).toBe(false);
    // The invite was for another address.
    expect(
      await co.answerInvite(
        { id: stranger, email: email(stranger) },
        invite!.id,
        true,
      ),
    ).toBe(false);
    expect(
      await co.answerInvite({ id: mate, email: email(mate) }, invite!.id, true),
    ).toBe(true);
    expect(await co.isLaunchMaker(product, mate)).toBe(true);
    expect((await co.coMakers(product)).map((person) => person.id)).toEqual([
      mate,
    ]);
    const { loadMaker } = await import("~/server/makers");
    expect((await loadMaker(mate))?.launches.map((l) => l.id)).toEqual([
      product,
    ]);
    const { saveReview } = await import("~/server/reviews");
    expect(
      await saveReview(product, mate, { rating: 5, body: "x".repeat(30) }),
    ).toMatchObject({ ok: false });
  });

  it("lets the owner remove a co-maker, and clears the invite", async () => {
    const [row] = await co.coMakerInvites(product);
    expect(await co.removeCoMaker(stranger, product, row!.id)).toBe(false);
    expect(await co.removeCoMaker(owner, product, row!.id)).toBe(true);
    expect(await co.isLaunchMaker(product, mate)).toBe(false);
    expect(
      await db.notification.count({
        where: { productId: product, type: "invite" },
      }),
    ).toBe(0);
  });
});
