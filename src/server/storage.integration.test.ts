import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Storage from "~/server/storage";

const database = process.env.LAUNCH_TEST_DATABASE;

const image = (n: number) =>
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, n + 1, n + 2, 0xff, 0xd9]);
const ignore = (_line: string) => undefined;
const dataUrl = (n: number) =>
  "data:image/jpeg;base64," + image(n).toString("base64");

describe.skipIf(!database)("proof screenshots in R2", () => {
  let db: typeof Db;
  let storage: typeof Storage;
  let store: ReturnType<typeof Storage.memoryStore>;
  const run = randomUUID().slice(0, 8);
  const user = "st-" + run;
  const site = `proof-${run}.example`;
  const sites = [1, 2, 3, 4].map((n) => `p${n}-${run}.example`);
  let orderId = "";
  const task = (siteDomain: string) =>
    db.directoryTask.findFirstOrThrow({ where: { siteDomain } });

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    storage = await import("~/server/storage");
    store = storage.memoryStore();
    storage.setObjectStore(store);
    await db.user.create({ data: { id: user, email: user + "@example.com" } });
    await db.submissionSite.createMany({
      data: [site, ...sites].map((domain) => ({
        domain,
        name: domain,
        access: "open",
        mode: "auto",
      })),
    });
    const order = await db.directoryOrder.create({
      data: {
        userId: user,
        website: `https://${run}.example/`,
        name: "P",
        tagline: "P",
        description: "A description that is long enough",
        category: "Other",
        logo: "",
        details: {},
        status: "paid",
        paidAt: new Date(),
        priceCents: 4900,
        tasks: {
          create: [site, ...sites].map((siteDomain) => ({
            siteDomain,
            status: "running",
            attempts: 1,
          })),
        },
      },
    });
    orderId = order.id;
  });
  afterAll(async () => {
    storage?.setObjectStore(undefined);
    await db.user.deleteMany({ where: { id: user } });
    await db.submissionSite.deleteMany({
      where: { domain: { in: [site, ...sites] } },
    });
    vi.unstubAllEnvs();
  });

  it("the worker saves the screenshot to R2 and the customer sees it", async () => {
    const queue = await import("~/worker/queue");
    const { loadProof } = await import("~/server/directory/dashboard");
    const { loadAdminProof } = await import("~/server/directory/admin");
    const t = await task(site);
    // A first run that will be retried: its screenshot is stored...
    await queue.recordResult(t.id, 1, {
      outcome: { kind: "give_up", reason: "other", note: "" },
      log: [],
      proof: dataUrl(1),
    });
    const first = (await task(site)).proof!;
    expect(first).toBe("r2:" + storage.proofKey(orderId, t.id, image(1)));
    expect(await loadAdminProof(t.id)).toEqual(image(1));
    // ...and replaced by the second run's, which deletes the first.
    await db.directoryTask.update({
      where: { id: t.id },
      data: { status: "running" },
    });
    await queue.recordResult(t.id, 2, {
      outcome: { kind: "submitted", listingUrl: null, note: "" },
      log: [],
      proof: dataUrl(2),
    });
    const second = (await task(site)).proof!;
    expect(second).toMatch(/^r2:proofs\//);
    expect(second).not.toBe(first);
    expect([...(await store.list(`proofs/${orderId}/${t.id}/`))]).toEqual([
      second.slice(3),
    ]);
    expect(await loadProof(orderId, t.id, user)).toEqual(image(2));
    expect(await loadProof(orderId, t.id, "someone-else")).toBeNull();
  });

  it("moves screenshots kept in the database, leaving rows that changed meanwhile", async () => {
    const { moveInlineProofs } = await import("~/server/directory/move-proofs");
    const { loadProof } = await import("~/server/directory/dashboard");
    const [a, b, c, d] = await Promise.all(sites.map(task));
    await db.directoryTask.update({
      where: { id: a!.id },
      data: { status: "submitted", proof: dataUrl(10) },
    });
    await db.directoryTask.update({
      where: { id: b!.id },
      data: { status: "live", proof: dataUrl(20) },
    });
    // Not a JPEG: left as it is.
    await db.directoryTask.update({
      where: { id: c!.id },
      data: { proof: "data:image/png;base64,AAAA" },
    });
    // An upload that R2 doesn't confirm: left in the database.
    await db.directoryTask.update({
      where: { id: d!.id },
      data: { proof: dataUrl(30) },
    });
    const size = (key: string) => store.objects.get(key)?.length ?? null;
    store.size = (key) =>
      Promise.resolve(key.includes(`/${d!.id}/`) ? 1 : size(key));
    const lines: string[] = [];
    const dry = await moveInlineProofs({ dryRun: true, log: ignore });
    expect(dry.moved).toBeGreaterThanOrEqual(4);
    expect((await task(sites[0]!)).proof).toBe(dataUrl(10));

    const done = await moveInlineProofs({ log: (l) => lines.push(l) });
    store.size = (key) => Promise.resolve(size(key));
    expect(done).toMatchObject({ moved: 2, skipped: 1, failed: 1 });
    expect(lines.some((l) => l.startsWith(d!.id + ": R2 has 1 bytes"))).toBe(
      true,
    );
    expect((await task(sites[0]!)).proof).toMatch(/^r2:/);
    expect((await task(sites[2]!)).proof).toBe("data:image/png;base64,AAAA");
    expect((await task(sites[3]!)).proof).toBe(dataUrl(30));
    expect(await loadProof(orderId, a!.id, user)).toEqual(image(10));
    expect(await loadProof(orderId, b!.id, user)).toEqual(image(20));

    // Running it again moves the one that failed, and nothing else.
    expect(await moveInlineProofs({ log: ignore })).toMatchObject({
      moved: 1,
      skipped: 1,
      failed: 0,
    });
  });

  it("deletes the account's screenshots from R2 with the account", async () => {
    const { deleteAccount } = await import("~/server/account");
    await db.directoryTask.updateMany({
      where: { orderId },
      data: { status: "submitted" },
    });
    expect(await store.list(`proofs/${orderId}/`)).not.toHaveLength(0);
    const other = await storage.storeProof("other-order", "t", dataUrl(5));
    expect(await deleteAccount(user)).toBe("deleted");
    expect(await store.list(`proofs/${orderId}/`)).toHaveLength(0);
    expect(store.objects.has(other!.slice(3))).toBe(true);
  });
});
