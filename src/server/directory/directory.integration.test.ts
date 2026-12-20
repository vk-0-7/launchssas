import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { exclusive } from "~/test/exclusive";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { db as Db } from "~/server/db";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("directory submission service", () => {
  let release: (() => Promise<void>) | undefined;
  let db: typeof Db;
  const run = randomUUID().slice(0, 8);
  const buyer = "dir-buyer-" + run;
  const rival = "dir-rival-" + run;
  const users = [buyer, rival];
  const website = `https://dir-${run}.example/`;
  const sites = [
    `auto-${run}.example`,
    `auto2-${run}.example`,
    `manual-${run}.example`,
    `off-${run}.example`,
  ];
  let logo = "";
  let orderId = "";

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "inbox.test.example");
    vi.stubEnv("AUTH_SECRET", "a-test-secret-that-is-long-enough-123");
    // Both this file and the other one use the submission site list.
    release = await exclusive("submission-sites");
    ({ db } = await import("~/server/db"));
    // Keep the bundled list out of this test: only these sites exist here.
    await db.directoryTask.deleteMany({});
    await db.submissionSite.deleteMany({});
    await db.submissionSite.createMany({
      data: [
        { domain: sites[0]!, name: "Auto", access: "open", mode: "auto" },
        { domain: sites[1]!, name: "Auto 2", access: "account", mode: "auto" },
        {
          domain: sites[2]!,
          name: "Manual",
          access: "account",
          mode: "manual",
          reason: "human_check",
        },
        {
          domain: sites[3]!,
          name: "Off",
          access: "open",
          mode: "off",
          reason: "paid_only",
        },
      ],
    });
    await db.user.createMany({
      data: users.map((id) => ({ id, email: id + "@example.com", name: id })),
    });
    logo =
      "data:image/webp;base64," +
      (
        await sharp({
          create: { width: 300, height: 300, channels: 3, background: "#0a0" },
        })
          .webp()
          .toBuffer()
      ).toString("base64");
  });

  afterAll(async () => {
    await db.directoryOrder.deleteMany({ where: { userId: { in: users } } });
    await db.submissionSite.deleteMany({ where: { domain: { in: sites } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
    await release?.();
  });

  const input = () => ({
    plan: "starter" as const,
    website,
    name: "DirApp",
    tagline: "Lists itself",
    description: "DirApp is a product that gets listed on directories.",
    category: "Productivity",
    logo,
    screenshot: "",
    details: { pricing: "Free", tags: "", twitter: "", makerName: "Sam" },
  });

  it("creates orders, queues tasks on payment once, and keeps a website to one paid order", async () => {
    const { createOrder, markOrderPaid, listOrders } = await import("./orders");
    const first = await createOrder(buyer, input());
    const second = await createOrder(rival, input());
    expect(first.ok && second.ok).toBe(true);
    orderId = (first as { id: string }).id;
    const rivalOrder = (second as { id: string }).id;
    expect(
      (await db.directoryOrder.findUniqueOrThrow({ where: { id: orderId } }))
        .logo,
    ).toMatch(/^data:image\/webp/);

    expect(await markOrderPaid(orderId, "pay_1")).toBe("paid");
    expect(await markOrderPaid(orderId, "pay_1")).toBe("already");
    // No listing email yet, so the customer is asked to set one up.
    expect(
      await db.emailNotification.findUnique({
        where: { dedupeKey: `directory-order:${orderId}:paid` },
        select: { kind: true, userId: true },
      }),
    ).toEqual({ kind: "directory_order", userId: buyer });
    const tasks = await db.directoryTask.findMany({
      where: { orderId },
      orderBy: { siteDomain: "asc" },
    });
    expect(tasks.map((t) => [t.siteDomain, t.status])).toEqual([
      [sites[0], "queued"],
      [sites[1], "queued"],
    ]);

    // The rival paid too, after the website was already taken.
    expect(await markOrderPaid(rivalOrder, "pay_2")).toBe("duplicate");
    expect(
      await db.directoryOrder.findUniqueOrThrow({ where: { id: rivalOrder } }),
    ).toMatchObject({
      status: "pending_payment",
      issue: "duplicate_after_payment",
    });
    expect(await createOrder(rival, input())).toEqual({
      ok: false,
      reason: "taken",
    });
    expect(await createOrder(buyer, input())).toMatchObject({
      ok: false,
      reason: "yours",
      orderId,
    });
    // URL variants of the same site are the same product.
    const variant = website.replace("https://", "http://www.") + "?ref=x";
    expect(await createOrder(rival, { ...input(), website: variant })).toEqual({
      ok: false,
      reason: "taken",
    });
    const [mine] = await listOrders(buyer);
    expect(mine!.summary).toEqual({
      progress: 2,
      review: 0,
      live: 0,
      failed: 0,
      total: 2,
    });
  });

  it("verifies a forwarded listing email and stores directory mail", async () => {
    const inbox = await import("./inbox");
    const box = await inbox.ensureInbox(buyer);
    expect(box.token).toMatch(/^l[a-z2-9]{11}$/);
    // Sending is not configured in tests, so the code is saved but the send fails.
    expect(
      await inbox.setListingEmail(buyer, "forward", "Listings@DirApp.example"),
    ).toEqual({ ok: false, reason: "send_failed" });
    const pending = await db.listingInbox.findUniqueOrThrow({
      where: { userId: buyer },
    });
    expect(pending).toMatchObject({
      status: "pending",
      listingEmail: "listings@dirapp.example",
    });
    expect(
      await inbox.setListingEmail(buyer, "forward", "x@y.example"),
    ).toEqual({ ok: false, reason: "too_soon" });

    const mime = (from: string, subject: string, body: string, id: string) =>
      `From: ${from}\r\nTo: listings@dirapp.example\r\nSubject: ${subject}\r\nMessage-ID: <${id}>\r\nContent-Type: text/html; charset=utf-8\r\n\r\n${body}`;
    const to = [`${box.token}@inbox.test.example`];
    const meta = {
      recipients: to,
      spfPass: true,
      dkimPass: false,
      virus: false,
    };
    expect(
      await inbox.ingestEmail(
        mime("hi@other.example", "Hello", "<p>x</p>", "a"),
        { ...meta, recipients: ["nobody@inbox.test.example"] },
      ),
    ).toBe("dropped");
    expect(
      await inbox.ingestEmail(
        mime("hi@other.example", "Bad", "<p>x</p>", "v"),
        { ...meta, virus: true },
      ),
    ).toBe("dropped");
    expect(
      await inbox.ingestEmail(
        mime(
          "noreply@ses.example",
          `Forwarding check ${pending.verifyCode}`,
          "<p>check</p>",
          "b",
        ),
        meta,
      ),
    ).toBe("verified");
    expect(await inbox.signupEmail(buyer)).toBe("listings@dirapp.example");

    await inbox.ingestEmail(
      mime(
        `Auto <hello@${sites[0]}>`,
        "Confirm your account",
        `<p>Your verification code is 482913.</p><a href="https://${sites[0]}/verify?t=1&amp;u=2">Confirm</a><a href="https://evil.example/x">x</a>`,
        "c",
      ),
      meta,
    );
    // Duplicate delivery is stored once.
    await inbox.ingestEmail(
      mime(`hello@${sites[0]}`, "Confirm your account", "<p>dup</p>", "c"),
      meta,
    );
    const mail = await inbox.directoryMail(
      buyer,
      sites[0]!,
      new Date(Date.now() - 60_000),
    );
    expect(mail).toHaveLength(1);
    expect(mail[0]).toMatchObject({
      codes: ["482913"],
      links: [`https://${sites[0]}/verify?t=1&u=2`],
    });
    expect(
      await inbox.directoryMail(
        buyer,
        sites[1]!,
        new Date(Date.now() - 60_000),
      ),
    ).toHaveLength(0);
    expect(
      await inbox.deleteOldInboundEmail(
        new Date(Date.now() + 15 * 24 * 3600 * 1000),
      ),
    ).toBeGreaterThanOrEqual(2);
  });

  it("claims one task per directory, records results and completes the order", async () => {
    const queue = await import("~/worker/queue");
    const first = await queue.claimTask();
    const second = await queue.claimTask();
    expect(first && second).toBeTruthy();
    expect(await queue.claimTask()).toBeNull();
    const claimed = await db.directoryTask.findMany({
      where: { id: { in: [first!, second!] } },
    });
    expect(new Set(claimed.map((t) => t.siteDomain))).toEqual(
      new Set([sites[0], sites[1]]),
    );
    expect(
      claimed.every((t) => t.status === "running" && t.attempts === 1),
    ).toBe(true);

    const byDomain = Object.fromEntries(
      claimed.map((t) => [t.siteDomain, t.id]),
    );
    await queue.recordResult(byDomain[sites[0]!]!, 1, {
      outcome: {
        kind: "submitted",
        listingUrl: `https://${sites[0]}/p/dirapp`,
        note: "",
      },
      log: ["fill …"],
      proof: "data:image/jpeg;base64,AAAA",
    });
    await queue.recordResult(byDomain[sites[1]!]!, 1, {
      outcome: { kind: "error", message: "timeout" },
      log: [],
      proof: null,
    });
    const retry = await db.directoryTask.findUniqueOrThrow({
      where: { id: byDomain[sites[1]!]! },
    });
    expect(retry).toMatchObject({ status: "queued", reason: "error" });
    expect(retry.runAfter.getTime()).toBeGreaterThan(
      Date.now() + 20 * 60 * 1000,
    );
    expect(await queue.claimTask()).toBeNull();

    // A CAPTCHA: machines go first. The directory is set aside (counted as a
    // failure, hidden from the customer) and the next directory the order
    // doesn't have yet (the "manual" site, now automatic) starts right away.
    await db.submissionSite.update({
      where: { domain: sites[2] },
      data: { mode: "auto" },
    });
    const captcha = byDomain[sites[1]!]!;
    await queue.recordResult(captcha, 1, {
      outcome: { kind: "give_up", reason: "human_check", note: "" },
      log: [],
      proof: null,
    });
    const { SET_ASIDE } = await import("./orders");
    const aside = await db.directoryTask.findUniqueOrThrow({
      where: { id: captcha },
    });
    expect(aside).toMatchObject({ status: "replaced", reason: "human_check" });
    expect(aside.note).toBe(`${SET_ASIDE} Replaced by ${sites[2]}`);
    expect(await queue.assistBacklog()).toBe(0);
    expect(
      await db.submissionSite.findUniqueOrThrow({
        where: { domain: sites[1] },
      }),
    ).toMatchObject({ mode: "auto", failures: 1 });
    // Failing more than working puts it behind the others for new orders.
    const { orderSites } = await import("./sites");
    expect((await orderSites()).map((site) => site.domain)).toEqual([
      sites[0],
      sites[2],
      sites[1],
    ]);
    const { loadOrder } = await import("./orders");
    const view = (await loadOrder(orderId, buyer))!;
    expect(view.tasks.map((t) => [t.siteDomain, t.status]).sort()).toEqual([
      [sites[0], "submitted"],
      [sites[2], "queued"],
    ]);

    // The replacement fails too and no directory is left: the set-aside
    // CAPTCHA directory comes back, now waiting for a person.
    const replacement = view.tasks.find((t) => t.siteDomain === sites[2])!;
    await queue.recordResult(replacement.id, 3, {
      outcome: { kind: "give_up", reason: "other", note: "" },
      log: [],
      proof: null,
    });
    expect(
      await db.directoryTask.findUniqueOrThrow({
        where: { id: replacement.id },
      }),
    ).toMatchObject({
      status: "replaced",
      reason: "agent_failed",
      note: `Replaced by ${sites[1]} (needs a person)`,
    });
    expect(
      await db.directoryTask.findUniqueOrThrow({ where: { id: captcha } }),
    ).toMatchObject({ status: "needs_manual", reason: "human_check" });
    expect(await queue.claimTask()).toBeNull();
    expect(await queue.assistBacklog()).toBe(1);
    expect(await queue.assistBacklog("another-order")).toBe(0);
    expect(await queue.claimAssistTask("another-order")).toBeNull();

    // The assist worker claims it without using up an attempt.
    expect(await queue.claimAssistTask()).toBe(captcha);
    expect(
      await db.directoryTask.findUniqueOrThrow({ where: { id: captcha } }),
    ).toMatchObject({ status: "running", reason: queue.ASSIST, attempts: 1 });
    expect(await queue.claimAssistTask()).toBeNull();
    // Its computer went away: back on the people's list (not the server
    // worker's queue). It never expires: it waits for a person.
    expect(
      await queue.sweep(new Date(Date.now() + 7 * 24 * 3600 * 1000)),
    ).toMatchObject({ stale: 0, staleAssist: 1, replaced: 0 });
    expect(
      await db.directoryTask.findUniqueOrThrow({ where: { id: captcha } }),
    ).toMatchObject({
      status: "needs_manual",
      reason: "human_check",
      claimedAt: null,
    });

    // An assist run that hits the check again (or errors) also goes back,
    // and isn't swapped or counted again.
    for (const outcome of [
      { kind: "give_up" as const, reason: "human_check" as const, note: "" },
      { kind: "error" as const, message: "timeout" },
    ]) {
      expect(await queue.claimAssistTask()).toBe(captcha);
      await queue.recordResult(
        captcha,
        1,
        { outcome, log: [], proof: null },
        new Date(),
        { assist: true },
      );
      expect(
        await db.directoryTask.findUniqueOrThrow({ where: { id: captcha } }),
      ).toMatchObject({
        status: "needs_manual",
        reason: "human_check",
        attempts: 1,
      });
    }
    // A directory skipped this session isn't offered again.
    expect(await queue.claimAssistTask(null, [captcha])).toBeNull();
    expect(
      (
        await db.submissionSite.findUniqueOrThrow({
          where: { domain: sites[1] },
        })
      ).failures,
    ).toBe(1);
    // The order stays open while it waits; an admin gives up on it.
    expect(
      (await db.directoryOrder.findUniqueOrThrow({ where: { id: orderId } }))
        .completedAt,
    ).toBeNull();
    const { resolveTask } = await import("./admin");
    expect(await resolveTask(buyer, captcha, "failed", "", "")).toMatchObject({
      ok: true,
    });

    // The listing goes live once its page links the product.
    const fetcher = vi.fn(() =>
      Promise.resolve(new Response(`<a href="${website}">DirApp</a>`)),
    );
    expect(
      await queue.checkLiveListings(fetcher as unknown as typeof fetch),
    ).toEqual({ checked: 1, live: 1 });
    expect(
      (
        await db.directoryTask.findUniqueOrThrow({
          where: { id: byDomain[sites[0]!]! },
        })
      ).status,
    ).toBe("live");

    // Every directory has ended, so the order finished and emailed totals.
    const { completeOrderIfDone } = await import("./orders");
    expect(
      (await db.directoryOrder.findUniqueOrThrow({ where: { id: orderId } }))
        .completedAt,
    ).not.toBeNull();
    expect(await completeOrderIfDone(db, orderId)).toBe(false);
    const done = await db.emailNotification.findUniqueOrThrow({
      where: { dedupeKey: `directory-order:${orderId}:done` },
    });
    expect(done.payload).toMatchObject({
      event: "done",
      live: 0,
      review: 1,
      failed: 1,
    });
  });

  it("encrypts directory passwords", async () => {
    const { seal, open, newPassword } = await import("./secret-box");
    const password = newPassword();
    expect(password).toMatch(/^[A-Za-z0-9-]{20,}$/);
    const sealed = seal(password);
    expect(sealed).not.toContain(password);
    expect(open(sealed)).toBe(password);
    expect(() => open(sealed.slice(0, -2) + "xx")).toThrow();
  });
});
