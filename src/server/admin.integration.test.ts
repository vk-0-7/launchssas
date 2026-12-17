import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Admin from "~/server/admin";

const database = process.env.LAUNCH_TEST_DATABASE;
const refunds = { create: vi.fn() };
vi.mock("~/server/dodo", () => ({ dodo: () => ({ refunds }) }));

describe.skipIf(!database)("admin actions", () => {
  let db: typeof Db;
  let admin: typeof Admin;
  const run = randomUUID().slice(0, 8);
  const adminId = "adm-" + run;
  const maker = "adm-maker-" + run;
  const fan = "adm-fan-" + run;
  const live = "admlive" + run;
  const paid = "admpaid" + run;
  const legacy = "admlegacy" + run;
  const copy = "admcopy" + run;
  const website = `https://adm-${run}.example/`;

  async function launch(id: string) {
    return db.productLaunch.findUniqueOrThrow({
      where: { id },
      select: { published: true, issue: true, refundId: true },
    });
  }
  const base = (id: string) => ({
    id,
    userId: maker,
    name: id,
    tagline: "Test",
    details: {},
    logo: "",
    gallery: [],
    plan: "Premium",
    total: 499,
  });

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    vi.stubEnv("ADMIN_EMAILS", ` Boss@Example.com , other@example.com`);
    ({ db } = await import("~/server/db"));
    admin = await import("~/server/admin");
    await db.user.createMany({
      data: [adminId, maker, fan].map((id) => ({
        id,
        email: id + "@example.com",
      })),
    });
    await db.productLaunch.create({
      data: { ...base(live), website, published: true },
    });
    await db.catalogListing.create({
      data: {
        slug: live,
        kind: "product",
        name: live,
        website,
        description: "Test",
        category: "Other",
        icon: "",
        tone: "orange",
        score: 4,
        launchedAt: new Date("2026-12-14T10:00:00Z"),
      },
    });
    await db.productLaunch.create({
      data: {
        ...base(paid),
        website: website + "paid",
        issue: "duplicate_after_payment",
        paymentId: "pay_" + run,
      },
    });
    await db.productLaunch.create({
      data: {
        ...base(legacy),
        website: website + "legacy",
        issue: "duplicate_after_payment",
      },
    });
  });

  afterAll(async () => {
    await db.productLaunch.deleteMany({ where: { userId: maker } });
    await db.catalogListing.deleteMany({ where: { slug: { in: [live] } } });
    await db.adminAction.deleteMany({ where: { adminId } });
    await db.user.deleteMany({ where: { id: { in: [adminId, maker, fan] } } });
    await db.$disconnect();
  });

  it("only lets verified ADMIN_EMAILS in", () => {
    expect(
      admin.isAdmin({ email: "boss@example.com", emailVerified: true }),
    ).toBe(true);
    expect(
      admin.isAdmin({ email: "BOSS@example.com ", emailVerified: true }),
    ).toBe(true);
    expect(
      admin.isAdmin({ email: "boss@example.com", emailVerified: false }),
    ).toBe(false);
    expect(
      admin.isAdmin({ email: "someone@example.com", emailVerified: true }),
    ).toBe(false);
    expect(admin.isAdmin(null)).toBe(false);
  });

  it("hides a launch, keeps its votes and data, and restores it", async () => {
    expect(await admin.hideLaunch(adminId, live, "spam")).toMatchObject({
      ok: true,
    });
    expect(await launch(live)).toMatchObject({
      published: false,
      issue: "removed_by_admin",
    });
    const hidden = await db.catalogListing.findUniqueOrThrow({
      where: { slug: live },
    });
    expect(hidden).toMatchObject({ kind: "hidden-product", score: 4 });
    expect((await admin.hideLaunch(adminId, live, "")).ok).toBe(false);

    expect(await admin.restoreLaunch(adminId, live)).toMatchObject({
      ok: true,
    });
    expect(await launch(live)).toMatchObject({ published: true, issue: null });
    const back = await db.catalogListing.findUniqueOrThrow({
      where: { slug: live },
    });
    expect(back).toMatchObject({ kind: "product", score: 4 });
    expect(back.launchedAt?.toISOString()).toBe("2026-12-14T10:00:00.000Z");
    const log = await db.adminAction.findMany({
      where: { adminId },
      orderBy: { createdAt: "asc" },
    });
    expect(log.map((row) => row.action)).toEqual([
      "launch.hide",
      "launch.restore",
    ]);
    expect(log[0]!.note).toBe("spam");
  });

  it("won't restore a launch whose website went live elsewhere", async () => {
    await admin.hideLaunch(adminId, live, "");
    await db.productLaunch.create({
      data: { ...base(copy), userId: fan, website, published: true },
    });
    expect(await admin.restoreLaunch(adminId, live)).toMatchObject({
      ok: false,
    });
    expect(await launch(live)).toMatchObject({
      published: false,
      issue: "removed_by_admin",
    });
    await db.productLaunch.delete({ where: { id: copy } });
  });

  it("emails the maker when their launch is hidden, restored or refunded", async () => {
    const kinds = await db.emailNotification.findMany({
      where: { productId: { in: [live, paid, legacy] }, kind: "launch_status" },
      orderBy: { createdAt: "asc" },
      select: { productId: true, payload: true, dedupeKey: true },
    });
    expect(
      kinds.map((row) => [
        row.productId,
        (row.payload as { event: string }).event,
      ]),
    ).toEqual([
      [live, "hidden"],
      [live, "restored"],
      [live, "hidden"],
    ]);
    expect(kinds[0]!.payload).toMatchObject({ note: "spam" });
  });

  it("refunds through Dodo once, and only launches that aren't live", async () => {
    await admin.restoreLaunch(adminId, live);
    expect(await admin.refundLaunch(adminId, live, "")).toMatchObject({
      ok: false,
    });

    refunds.create.mockRejectedValueOnce(new Error("Insufficient balance"));
    const failed = await admin.refundLaunch(adminId, paid, "duplicate");
    expect(failed).toMatchObject({ ok: false });
    expect(failed.message).toContain("Insufficient balance");
    expect(await launch(paid)).toMatchObject({
      issue: "duplicate_after_payment",
      refundId: null,
    });

    refunds.create.mockResolvedValueOnce({
      refund_id: "ref_1",
      status: "pending",
    });
    expect(await admin.refundLaunch(adminId, paid, "duplicate")).toMatchObject({
      ok: true,
    });
    expect(refunds.create).toHaveBeenLastCalledWith({
      payment_id: "pay_" + run,
      reason: "duplicate",
    });
    expect(await launch(paid)).toMatchObject({
      issue: "refunded",
      refundId: "ref_1",
    });
    expect(await admin.refundLaunch(adminId, paid, "")).toMatchObject({
      ok: false,
    });
    expect(refunds.create).toHaveBeenCalledTimes(2);
    expect(
      await db.emailNotification.count({
        where: { dedupeKey: `refund:${paid}` },
      }),
    ).toBe(1);
  });

  it("records refunds made in the Dodo dashboard for launches without a payment id", async () => {
    expect(await admin.refundLaunch(adminId, legacy, "")).toMatchObject({
      ok: false,
    });
    expect(
      await admin.markRefunded(adminId, legacy, "done in Dodo"),
    ).toMatchObject({ ok: true });
    expect(await launch(legacy)).toMatchObject({
      issue: "refunded",
      refundId: "manual",
    });
    expect(await admin.markRefunded(adminId, legacy, "")).toMatchObject({
      ok: false,
    });
    expect(await admin.markRefunded(adminId, live, "")).toMatchObject({
      ok: false,
    });
    // A paid launch that never went live and has no issue recorded yet.
    const quiet = legacy + "q";
    await db.productLaunch.create({
      data: { ...base(quiet), website: website + "quiet" },
    });
    expect(await admin.markRefunded(adminId, quiet, "")).toMatchObject({
      ok: true,
    });
    await db.productLaunch.delete({ where: { id: quiet } });
  });

  it("deletes any comment with its replies and fixes the count", async () => {
    const comment = await db.productComment.create({
      data: { productId: live, userId: fan, body: "Buy cheap pills" },
    });
    await db.productComment.create({
      data: { productId: live, userId: maker, body: "?", parentId: comment.id },
    });
    await db.catalogListing.update({
      where: { slug: live },
      data: { comments: 2 },
    });
    expect(await admin.removeComment(adminId, comment.id)).toMatchObject({
      ok: true,
    });
    expect(await db.productComment.count({ where: { productId: live } })).toBe(
      0,
    );
    expect(
      (await db.catalogListing.findUniqueOrThrow({ where: { slug: live } }))
        .comments,
    ).toBe(0);
    expect(await admin.removeComment(adminId, comment.id)).toMatchObject({
      ok: false,
    });
  });

  it("tracks directory requests and retries failed emails", async () => {
    const request = await db.directorySubmission.create({
      data: { productName: "X", website, email: "req-" + run + "@example.com" },
    });
    expect(request.status).toBe("new");
    await admin.setDirectoryStatus(
      adminId,
      request.id,
      "done",
      "listed: https://dir.example/x",
      true,
    );
    // Saving again doesn't email twice; "in progress" never emails.
    await admin.setDirectoryStatus(adminId, request.id, "done", "again", true);
    await admin.setDirectoryStatus(
      adminId,
      request.id,
      "in_progress",
      "",
      true,
    );
    const mails = await db.emailNotification.findMany({
      where: { toEmail: "req-" + run + "@example.com" },
    });
    expect(mails.map((mail) => mail.dedupeKey)).toEqual([
      `directory:${request.id}:done`,
    ]);
    expect(mails[0]!.payload).toMatchObject({
      note: "listed: https://dir.example/x",
    });
    await db.emailNotification.deleteMany({ where: { id: mails[0]!.id } });
    await admin.setDirectoryStatus(
      adminId,
      request.id,
      "done",
      "listed: https://dir.example/x",
    );
    const done = await db.directorySubmission.findUniqueOrThrow({
      where: { id: request.id },
    });
    expect(done).toMatchObject({
      status: "done",
      note: "listed: https://dir.example/x",
    });
    expect(done.handledAt).not.toBeNull();
    const { rows } = await admin.listDirectoryRequests("done", "req-" + run, 1);
    expect(rows.map((row) => row.id)).toEqual([request.id]);
    await db.directorySubmission.delete({ where: { id: request.id } });

    const email = await db.emailNotification.create({
      data: {
        userId: maker,
        productId: live,
        kind: "comment",
        payload: {},
        status: "failed",
        error: "x",
        attempts: 3,
      },
    });
    expect(await admin.retryEmail(adminId, email.id)).toMatchObject({
      ok: true,
    });
    expect(
      await db.emailNotification.findUniqueOrThrow({ where: { id: email.id } }),
    ).toMatchObject({
      status: "pending",
      attempts: 0,
      error: null,
    });
    expect(await admin.retryEmail(adminId, email.id)).toMatchObject({
      ok: false,
    });
    await db.emailNotification.delete({ where: { id: email.id } });
  });

  it("lists launches with their makers and filters", async () => {
    const { rows } = await admin.listLaunches("refunded", run, 1);
    expect(rows.map((row) => row.id).sort()).toEqual([legacy, paid].sort());
    expect(rows[0]!.user.email).toBe(maker + "@example.com");
  });
});
