import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { db as Db } from "~/server/db";
import type { allow as Allow } from "./rate-limit";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("rate limits", () => {
  let db: typeof Db;
  let allow: typeof Allow;
  const key = "test:" + randomUUID();

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    ({ allow } = await import("./rate-limit"));
  });
  afterAll(async () => {
    await db.rateLimit.deleteMany({ where: { key } });
    vi.unstubAllEnvs();
  });

  it("allows up to the limit, then refuses until the window passes", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => allow(key, 3, 60_000)),
    );
    expect(results.filter(Boolean)).toHaveLength(3);
    await db.rateLimit.update({
      where: { key },
      data: { windowStart: new Date(Date.now() - 61_000) },
    });
    expect(await allow(key, 3, 60_000)).toBe(true);
    expect((await db.rateLimit.findUnique({ where: { key } }))?.count).toBe(1);
  });
});
