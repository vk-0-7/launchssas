import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Queue from "./queue";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("submitting before an email is connected", () => {
  let db: typeof Db;
  let queue: typeof Queue;
  const run = randomUUID().slice(0, 8);
  const user = "q-" + run;
  const [open, hidden, account] = ["a", "b", "c"].map(
    (name) => `${name}-${run}.example`,
  ) as [string, string, string];
  const task = (siteDomain: string) =>
    db.directoryTask.findFirstOrThrow({ where: { siteDomain } });

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "inbox.example.com");
    ({ db } = await import("~/server/db"));
    queue = await import("./queue");
    await db.user.create({ data: { id: user, email: user + "@example.com" } });
    await db.submissionSite.createMany({
      data: [open, hidden, account].map((domain) => ({
        domain,
        name: domain,
        access: domain === account ? "account" : "open",
        mode: "auto",
      })),
    });
    await db.directoryOrder.create({
      data: {
        userId: user,
        website: `https://${run}.example/`,
        name: "Q",
        tagline: "Q",
        description: "A description that is long enough",
        category: "Other",
        logo: "",
        details: {},
        status: "paid",
        paidAt: new Date(),
        priceCents: 4900,
        tasks: {
          create: [open, hidden, account].map((siteDomain) => ({ siteDomain })),
        },
      },
    });
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: user } });
    await db.submissionSite.deleteMany({
      where: { domain: { in: [open, hidden, account] } },
    });
    vi.unstubAllEnvs();
  });

  it("claims nothing without any address to give", async () => {
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "");
    expect(await queue.claimTask()).toBeNull();
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "inbox.example.com");
  });

  it("submits open forms and holds the rest for the customer", async () => {
    const claimed = [await queue.claimTask(), await queue.claimTask()];
    expect(new Set(claimed)).toEqual(
      new Set([(await task(open)).id, (await task(hidden)).id]),
    );
    expect(await queue.claimTask()).toBeNull();
    const job = await queue.loadJob(claimed[0]!);
    expect(job.emailConnected).toBe(false);
    expect(job.email).toMatch(/@inbox\.example\.com$/);

    // An "open" directory that turns out to need an account waits too.
    await queue.recordResult((await task(hidden)).id, 1, {
      outcome: { kind: "give_up", reason: "email_needed", note: "" },
      log: [],
      proof: null,
    });
    expect(await task(hidden)).toMatchObject({
      status: "queued",
      reason: "email_needed",
    });
    expect(await queue.claimTask()).toBeNull();
  });

  it("picks the rest up once the email is connected", async () => {
    await db.listingInbox.update({
      where: { userId: user },
      data: { status: "verified", listingEmail: "listings@acme.example" },
    });
    const claimed = [await queue.claimTask(), await queue.claimTask()];
    expect(new Set(claimed)).toEqual(
      new Set([(await task(hidden)).id, (await task(account)).id]),
    );
    expect(await queue.loadJob(claimed[0]!)).toMatchObject({
      emailConnected: true,
      email: "listings@acme.example",
    });
  });

  // The tests below need this order to run out of directories: other test
  // files may leave automatic sites in the database, so set them aside.
  let others: string[] = [];
  const onlyOurs = async () => {
    others = (
      await db.submissionSite.findMany({
        where: { mode: "auto", domain: { notIn: [open, hidden, account] } },
        select: { domain: true },
      })
    ).map((site) => site.domain);
    await db.submissionSite.updateMany({
      where: { domain: { in: others } },
      data: { mode: "manual" },
    });
  };
  afterAll(() =>
    db.submissionSite.updateMany({
      where: { domain: { in: others } },
      data: { mode: "auto" },
    }),
  );

  it("retries once, and not at all where a directory has never worked", async () => {
    await onlyOurs();
    const result = {
      outcome: { kind: "give_up" as const, reason: "other" as const, note: "" },
      log: [],
      proof: null,
    };
    // First run: one more try.
    await queue.recordResult((await task(hidden)).id, 1, result);
    expect(await task(hidden)).toMatchObject({
      status: "queued",
      reason: "other",
    });
    // Second run: swapped (nothing left to swap in here, so it failed).
    await queue.recordResult((await task(hidden)).id, 2, result);
    expect(await task(hidden)).toMatchObject({
      status: "failed",
      reason: "agent_failed",
    });
    // A directory that has failed twice and never worked: no second try.
    await db.submissionSite.update({
      where: { domain: account },
      data: { successes: 0, failures: 2 },
    });
    await queue.recordResult((await task(account)).id, 1, result);
    expect(await task(account)).toMatchObject({
      status: "failed",
      reason: "agent_failed",
    });
  });

  it("swaps a directory that needs an email right away on a free order", async () => {
    await onlyOurs();
    const free = await db.directoryOrder.create({
      data: {
        userId: user,
        website: `https://free-${run}.example/`,
        name: "Free",
        tagline: "F",
        description: "A description that is long enough",
        category: "Other",
        logo: "",
        details: {},
        status: "paid",
        paidAt: new Date(),
        priceCents: 0,
        directoryLimit: 1,
        tasks: {
          create: [{ siteDomain: open, status: "running", attempts: 1 }],
        },
      },
      include: { tasks: true },
    });
    const before = await db.submissionSite.findUniqueOrThrow({
      where: { domain: open },
    });
    await queue.recordResult(free.tasks[0]!.id, 1, {
      outcome: { kind: "give_up", reason: "email_needed", note: "" },
      log: [],
      proof: null,
    });
    // Replaced by the next open form (never the one that needs an account),
    // and not held against the directory.
    expect(
      await db.directoryTask.findUniqueOrThrow({
        where: { id: free.tasks[0]!.id },
      }),
    ).toMatchObject({
      status: "replaced",
      reason: "email_needed",
      note: `Replaced by ${hidden}`,
    });
    expect(
      await db.directoryTask.findMany({
        where: { orderId: free.id, status: "queued" },
        select: { siteDomain: true },
      }),
    ).toEqual([{ siteDomain: hidden }]);
    expect(
      (await db.submissionSite.findUniqueOrThrow({ where: { domain: open } }))
        .failures,
    ).toBe(before.failures);
    await db.directoryOrder.delete({ where: { id: free.id } });
  });

  it("keeps a CAPTCHA directory for a person when none is left to swap in", async () => {
    await queue.recordResult((await task(open)).id, 1, {
      outcome: { kind: "give_up", reason: "human_check", note: "" },
      log: [],
      proof: null,
    });
    expect(await task(open)).toMatchObject({
      status: "needs_manual",
      reason: "human_check",
    });
    expect(await queue.assistBacklog()).toBeGreaterThanOrEqual(1);
  });
});
