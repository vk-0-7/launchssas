import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { Browser } from "playwright-core";
import { exclusive } from "~/test/exclusive";
import type { db as Db } from "~/server/db";

const database = process.env.LAUNCH_TEST_DATABASE;
const browsers = process.env.RUN_BROWSER_TESTS === "1";

/**
 * Remote assist: an admin passes a human check from the admin page while the
 * worker runs the agent. The browser part needs a Chromium
 * (RUN_BROWSER_TESTS=1, and CHROMIUM_PATH if needed).
 */
describe.skipIf(!database)("remote assist", () => {
  let release: (() => Promise<void>) | undefined;
  let db: typeof Db;
  const run = randomUUID().slice(0, 8);
  const user = "assist-admin-" + run;
  const sites = [`captcha-${run}.example`, `other-${run}.example`];
  let orderId = "";

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "inbox.test.example");
    release = await exclusive("submission-sites");
    ({ db } = await import("~/server/db"));
    await db.user.create({
      data: { id: user, email: user + "@example.com", name: "Admin" },
    });
    await db.submissionSite.createMany({
      data: sites.map((domain) => ({
        domain,
        name: domain,
        access: "open",
        mode: "auto",
      })),
    });
    orderId = (
      await db.directoryOrder.create({
        data: {
          userId: user,
          website: `https://assist-${run}.example/`,
          name: "AssistApp",
          tagline: "t",
          description: "A product for the remote assist test.",
          category: "Other",
          logo: "data:image/webp;base64,AAAA",
          details: {},
          status: "paid",
          paidAt: new Date(),
          priceCents: 4900,
        },
      })
    ).id;
  });

  afterAll(async () => {
    await db.directoryOrder.deleteMany({ where: { userId: user } });
    await db.submissionSite.deleteMany({ where: { domain: { in: sites } } });
    await db.user.deleteMany({ where: { id: user } });
    await db.$disconnect();
    await release?.();
  });

  const waitingTask = (domain: string) =>
    db.directoryTask.create({
      data: {
        orderId,
        siteDomain: domain,
        status: "needs_manual",
        reason: "human_check",
        runAfter: new Date(Date.now() + 3600_000),
      },
    });

  it("starts a session, hands the task to the worker and takes input only on the admin's turn", async () => {
    const assist = await import("./assist");
    const queue = await import("~/worker/queue");
    const task = await waitingTask(sites[0]!);
    const other = await waitingTask(sites[1]!);

    expect((await assist.assistQueue()).map((t) => t.id)).toEqual(
      expect.arrayContaining([task.id, other.id]),
    );
    // Nothing requested yet: the worker has nothing to do.
    expect(await queue.claimRemoteAssist()).toBeNull();
    expect(await assist.startAssist(user, task.id)).toEqual({ ok: true });
    expect(
      await db.assistSession.findUniqueOrThrow({ where: { taskId: task.id } }),
    ).toMatchObject({ state: "requested", adminId: user });

    // The worker picks it up: the task runs as an assist run.
    expect(await queue.claimRemoteAssist()).toBe(task.id);
    expect(
      await db.directoryTask.findUniqueOrThrow({ where: { id: task.id } }),
    ).toMatchObject({ status: "running", reason: queue.ASSIST });
    expect(
      (await db.assistSession.findUniqueOrThrow({ where: { taskId: task.id } }))
        .state,
    ).toBe("working");
    expect(await queue.claimRemoteAssist()).toBeNull();
    // The terminal assist worker and the server worker leave it alone.
    expect(await queue.claimAssistTask()).toBe(other.id);
    await db.directoryTask.update({
      where: { id: other.id },
      data: { status: "needs_manual", reason: "human_check" },
    });
    expect(await queue.claimTask()).toBeNull();

    // Opening the page again rejoins the session.
    expect(await assist.startAssist(user, task.id)).toEqual({ ok: true });
    // Input waits for the admin's turn.
    expect(
      await assist.sendAssistInput(task.id, { kind: "click", x: 5, y: 5 }),
    ).toBe(false);
    await db.assistSession.update({
      where: { taskId: task.id },
      data: { state: "waiting", kind: "widget", note: "CAPTCHA" },
    });
    expect(
      await assist.sendAssistInput(task.id, { kind: "click", x: 5, y: 5 }),
    ).toBe(true);
    expect(
      await db.assistInput.findMany({
        where: { taskId: task.id },
        select: { kind: true, x: true, y: true },
      }),
    ).toEqual([{ kind: "click", x: 5, y: 5 }]);

    // The view sends a frame only when it's newer than the page's.
    const frameAt = new Date();
    await db.assistSession.update({
      where: { taskId: task.id },
      data: { frame: "data:image/jpeg;base64,AAAA", frameAt },
    });
    const first = (await assist.assistView(task.id, null))!;
    expect(first).toMatchObject({
      state: "waiting",
      kind: "widget",
      frame: "data:image/jpeg;base64,AAAA",
      site: sites[0],
      product: "AssistApp",
      next: null,
    });
    expect((await assist.assistView(task.id, frameAt))!.frame).toBeNull();

    // The worker went away mid-session: interrupted.
    await db.directoryTask.update({
      where: { id: task.id },
      data: { status: "needs_manual", reason: "human_check" },
    });
    expect(await queue.expireAssistSessions()).toBe(1);
    const ended = (await assist.assistView(task.id, null))!;
    expect(ended).toMatchObject({ state: "finished", result: "interrupted" });
    // The next directory waiting is offered.
    expect(ended.next).toBe(other.id);
    // Input after the end goes nowhere.
    expect(await assist.sendAssistInput(task.id, { kind: "done" })).toBe(false);

    // A request the admin walked away from before the worker took it.
    expect(await assist.startAssist(user, other.id)).toEqual({ ok: true });
    await db.assistSession.update({
      where: { taskId: other.id },
      data: { viewerAt: new Date(Date.now() - 3 * 60_000) },
    });
    expect(await queue.expireAssistSessions()).toBe(1);
    expect(
      await db.assistSession.findUniqueOrThrow({ where: { taskId: other.id } }),
    ).toMatchObject({ state: "finished", result: "abandoned" });
    expect(await queue.claimRemoteAssist()).toBeNull();

    // A directory that isn't waiting for a person can't be started.
    await db.directoryTask.update({
      where: { id: other.id },
      data: { status: "submitted", reason: null },
    });
    expect(await assist.startAssist(user, other.id)).toMatchObject({
      ok: false,
      status: 409,
    });
    expect(await assist.startAssist(user, "missing")).toMatchObject({
      ok: false,
      status: 404,
    });
    // Starting again resets a finished session.
    expect(await assist.startAssist(user, task.id)).toEqual({ ok: true });
    expect(
      await db.assistSession.findUniqueOrThrow({ where: { taskId: task.id } }),
    ).toMatchObject({ state: "requested", result: null, frame: null });
    expect(await db.assistInput.count({ where: { taskId: task.id } })).toBe(0);
  });

  describe.skipIf(!browsers)("in a browser", () => {
    let browser: Browser;
    let server: Server;
    let base = "";

    beforeAll(async () => {
      server = createServer((_req, res) => {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`<!doctype html><html><body style="margin:0">
          <button id="check" style="position:absolute;left:100px;top:200px;width:120px;height:60px"
            onclick="this.textContent='checked'">I'm human</button>
          <input id="answer" style="position:absolute;left:100px;top:400px;width:300px;height:40px">
          </body></html>`);
      });
      await new Promise<void>((resolve) =>
        server.listen(0, "127.0.0.1", resolve),
      );
      const address = server.address();
      base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
      const { chromium } = await import("playwright-core");
      browser = await chromium.launch(
        process.env.CHROMIUM_PATH
          ? { executablePath: process.env.CHROMIUM_PATH }
          : {},
      );
    });

    afterAll(async () => {
      await browser?.close();
      server?.close();
    });

    const session = async (taskId: string) => {
      const assist = await import("./assist");
      await db.directoryTask.update({
        where: { id: taskId },
        data: {
          status: "needs_manual",
          reason: "human_check",
          runAfter: new Date(Date.now() + 3600_000),
        },
      });
      await assist.startAssist(user, taskId);
      await db.assistSession.update({
        where: { taskId },
        data: { state: "working" },
      });
      return assist;
    };
    const until = async (check: () => Promise<boolean>) => {
      for (let i = 0; i < 100; i++) {
        if (await check()) return;
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error("Timed out");
    };

    it("streams the browser and replays the admin's taps and typing until Done", async () => {
      const task = await db.directoryTask.findFirstOrThrow({
        where: { orderId, siteDomain: sites[0] },
      });
      const assist = await session(task.id);
      const { remoteSession } = await import("~/worker/remote");
      const context = await browser.newContext({
        viewport: { ...assist.ASSIST_VIEWPORT },
      });
      const page = await context.newPage();
      await page.goto(base + "/");
      const remote = remoteSession(task.id);
      remote.attach(context);
      const answer = remote.help(page, "widget", "A CAPTCHA is on the page");

      await until(
        async () =>
          (
            await db.assistSession.findUniqueOrThrow({
              where: { taskId: task.id },
            })
          ).state === "waiting",
      );
      const waiting = (await assist.assistView(task.id, null))!;
      expect(waiting).toMatchObject({
        kind: "widget",
        note: "A CAPTCHA is on the page",
        pageUrl: base + "/",
      });
      expect(waiting.frame).toMatch(/^data:image\/jpeg;base64,/);

      // The admin taps the button, taps the field and types, then is done.
      for (const input of [
        { kind: "click", x: 160, y: 230 },
        { kind: "click", x: 200, y: 420 },
        { kind: "type", text: "seven" },
        { kind: "key", text: "Tab" },
        { kind: "done" },
      ] as const)
        expect(await assist.sendAssistInput(task.id, input)).toBe(true);
      expect(await answer).toBe("cleared");
      expect(await page.textContent("#check")).toBe("checked");
      expect(await page.inputValue("#answer")).toBe("seven");
      // Back to the agent; the session ends with the task's result.
      expect(
        (
          await db.assistSession.findUniqueOrThrow({
            where: { taskId: task.id },
          })
        ).state,
      ).toBe("working");
      await remote.finish("submitted");
      expect(
        await db.assistSession.findUniqueOrThrow({
          where: { taskId: task.id },
        }),
      ).toMatchObject({ state: "finished", result: "submitted" });
      await context.close();
    }, 60_000);

    it("skips when the admin says so, or stops waiting when they're gone", async () => {
      const task = await db.directoryTask.findFirstOrThrow({
        where: { orderId, siteDomain: sites[0] },
      });
      const assist = await session(task.id);
      const { remoteSession } = await import("~/worker/remote");
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(base + "/");

      const skipping = remoteSession(task.id);
      skipping.attach(context);
      const skipped = skipping.help(page, "asked", "What is 2 + 1?");
      await until(
        async () =>
          (
            await db.assistSession.findUniqueOrThrow({
              where: { taskId: task.id },
            })
          ).state === "waiting",
      );
      await assist.sendAssistInput(task.id, { kind: "skip" });
      expect(await skipped).toBe("skip");
      await skipping.finish("needs_manual");

      // Nobody answers before the time limit.
      await session(task.id);
      const quiet = remoteSession(task.id, { timeoutMs: 1500 });
      quiet.attach(context);
      expect(await quiet.help(page, "widget", "CAPTCHA")).toBe("skip");
      await quiet.finish("needs_manual");
      await context.close();
    }, 60_000);
  });
});
