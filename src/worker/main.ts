/**
 * The directory submission worker. Run it on a server with a browser:
 *   pnpm worker
 * It needs DATABASE_URL, OPENAI_API_KEY and the same AUTH_SECRET (or
 * DIRECTORY_SECRET_KEY) as the web app. See README "Directory submissions".
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext } from "playwright-core";
import sharp from "sharp";
import { db } from "~/server/db";
import { notificationSender } from "~/server/email";
import { deliverPendingEmails } from "~/server/email-notifications";
import { directoryMail } from "~/server/directory/inbox";
import { newPassword, open, seal } from "~/server/directory/secret-box";
import { syncSubmissionSites, trackedUrl } from "~/server/directory/sites";
import { extractProduct } from "~/server/product-ai";
import { runAgent, type HumanHelp } from "./agent";
import { remoteSession } from "./remote";
import { ASSIST_VIEWPORT } from "~/server/directory/assist";
import { openAIModel } from "./openai";
import { idleGate } from "./idle";
import { startWakeServer } from "./wake-server";
import {
  checkLiveListings,
  claimRemoteAssist,
  claimTask,
  expireAssistSessions,
  loadJob,
  nextDueAt,
  recordResult,
  sweep,
} from "./queue";

const concurrency = Math.max(
  1,
  Math.floor(Number(process.env.WORKER_CONCURRENCY ?? 2)) || 1,
);
let stopping = false;
/**
 * The loops below (submission slots, remote assist, housekeeping) share one
 * idle gate: with nothing to do they all go quiet and drop the database
 * connection, so Neon can scale to zero. The web app wakes them when there
 * is new work; otherwise they sleep until the next retry or listing check
 * is due (housekeeping works that out), and at most IDLE_WAIT.
 */
const IDLE_WAIT = 6 * 60 * 60 * 1000;
const gate = idleGate({
  loops: concurrency + 2,
  idleWait: IDLE_WAIT,
  onIdle: async () => {
    console.log(
      "Nothing to do: idle until the site wakes the worker or a retry or listing check is due.",
    );
    await db.$disconnect().catch(() => undefined);
  },
});

async function pngFile(
  dir: string,
  name: string,
  dataUrl: string | null,
  size: number,
) {
  if (!dataUrl) return null;
  const path = join(dir, name + ".png");
  const bytes = await sharp(Buffer.from(dataUrl.split(",")[1]!, "base64"))
    .resize(size, size, { fit: "inside", withoutEnlargement: false })
    .png()
    .toBuffer();
  await writeFile(path, bytes);
  return path;
}

async function accountPassword(userId: string, domain: string, email: string) {
  const existing = await db.directoryAccount.findUnique({
    where: { userId_siteDomain_email: { userId, siteDomain: domain, email } },
  });
  if (existing) return open(existing.secret);
  const password = newPassword();
  await db.directoryAccount.create({
    data: { userId, siteDomain: domain, email, secret: seal(password) },
  });
  return password;
}

/**
 * The product's pricing model, read from its website once per order when the
 * maker didn't give one (directories often require it).
 */
async function orderPricing(order: {
  id: string;
  website: string;
  details: unknown;
}) {
  const details = (order.details ?? {}) as Record<string, string>;
  if (details.pricing || details.pricingChecked) return details.pricing ?? "";
  let pricing = "";
  try {
    const facts = await extractProduct({
      mode: "Fill",
      website: order.website,
    });
    if ("pricing" in facts && typeof facts.pricing === "string")
      pricing = facts.pricing;
  } catch {
    // Unreadable site: the agent picks the closest option if it must.
  }
  const fresh = await db.directoryOrder.findUnique({
    where: { id: order.id },
    select: { details: true },
  });
  const current = (fresh?.details ?? {}) as Record<string, string>;
  if (!current.pricing)
    await db.directoryOrder.update({
      where: { id: order.id },
      data: { details: { ...current, pricing, pricingChecked: "1" } },
    });
  if (current.pricing) return current.pricing;
  return pricing;
}

/**
 * Runs one directory for a claimed task and records the result. `assist`:
 * the assist worker's hook, when a person passes human checks.
 */
export async function runTask(
  browser: Browser,
  taskId: string,
  {
    assist,
    onContext,
  }: {
    assist?: HumanHelp;
    /**
     * Called with the task's browser context, e.g. to stream it. What it
     * returns runs just before the context closes.
     */
    onContext?: (context: BrowserContext) => (() => Promise<void>) | void;
  } = {},
) {
  const { task, order, site, email, emailConnected } = await loadJob(taskId);
  const details = order.details as Record<string, string>;
  const pricing = await orderPricing(order);
  const dir = await mkdtemp(join(tmpdir(), "lms-task-"));
  const context = await browser.newContext({
    viewport: { ...ASSIST_VIEWPORT },
    locale: "en-US",
  });
  context.setDefaultTimeout(15000);
  const beforeClose = onContext?.(context);
  // A retry also sees mail that arrived after the last attempt gave up
  // (e.g. a slow verification email), but never mail from before the first.
  const since = new Date(
    Math.max(
      task.createdAt.getTime(),
      Date.now() - (task.attempts > 1 ? 24 * 60 : 2) * 60 * 1000,
    ),
  );
  try {
    const result = await runAgent(
      {
        context,
        site,
        product: {
          name: order.name,
          tagline: order.tagline,
          description: order.description,
          category: order.category,
          pricing,
          tags: details.tags ?? "",
          twitter: details.twitter ?? "",
          makerName: details.makerName?.trim()
            ? details.makerName.trim()
            : "Anon",
          city: details.city?.trim() ? details.city.trim() : "San Francisco",
          phone: details.phone ?? "",
          address: details.address ?? "",
          website: trackedUrl(order.website, site.domain),
          email,
        },
        emailConnected,
        password: () => accountPassword(order.userId, site.domain, email),
        files: {
          logo: (await pngFile(dir, "logo", order.logo, 512))!,
          screenshot: await pngFile(dir, "screenshot", order.screenshot, 1400),
        },
        readMail: () => directoryMail(order.userId, site.domain, since),
        assist,
      },
      openAIModel({
        apiKey: process.env.OPENAI_API_KEY!,
        model:
          process.env.OPENAI_AGENT_MODEL ??
          process.env.OPENAI_EXTRACTION_MODEL ??
          "gpt-6-luna",
      }),
    );
    // A database blip here must not send the directory round again: that
    // would submit the product twice.
    for (let tries = 1; ; tries++) {
      try {
        await recordResult(taskId, task.attempts, result, new Date(), {
          assist: !!assist,
        });
        break;
      } catch (error) {
        if (tries >= 5) throw error;
        await new Promise((r) => setTimeout(r, 3000 * tries));
      }
    }
    console.log(
      `${site.domain} for ${order.id}: ${result.outcome.kind}${"reason" in result.outcome ? " " + result.outcome.reason : "message" in result.outcome ? " " + result.outcome.message : ""}`,
    );
    return result.outcome.kind === "error" && !!result.outcome.service;
  } finally {
    await beforeClose?.().catch(() => undefined);
    await context.close().catch(() => undefined);
    await rm(dir, { recursive: true, force: true });
  }
}

let browser: Promise<Browser> | null = null;

/** The shared browser, started again if it crashed (e.g. out of memory). */
async function sharedBrowser(): Promise<Browser> {
  const seen = browser;
  const current = await seen?.catch(() => null);
  if (current?.isConnected()) return current;
  // Only the first slot to notice starts a new one; the others wait for it.
  if (browser === seen)
    browser = chromium.launch({
      headless: true,
      ...(process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH }
        : {}),
    });
  return browser!;
}

async function slot() {
  while (!stopping) {
    const taskId = await claimTask().catch((error: unknown) => {
      console.error("Claim failed:", error);
      return null;
    });
    if (!taskId) {
      await gate.rest(15000);
      continue;
    }
    gate.begin();
    let outage = false;
    try {
      outage = await runTask(await sharedBrowser(), taskId);
    } catch (error) {
      console.error(`Task ${taskId} crashed:`, error);
      const task = await db.directoryTask
        .findUnique({ where: { id: taskId }, select: { attempts: true } })
        .catch(() => null);
      await recordResult(taskId, task?.attempts ?? 99, {
        outcome: {
          kind: "error",
          message: error instanceof Error ? error.message : "crashed",
        },
        log: [],
        proof: null,
      }).catch(() => undefined);
    } finally {
      gate.end();
    }
    if (outage && !stopping) {
      console.error("OpenAI is unavailable. Check the key and credit.");
      await new Promise((r) => setTimeout(r, 60000));
    }
  }
}

/**
 * Directories an admin is solving from the admin page (remote assist): one
 * at a time, picked up within seconds, beside the regular slots.
 */
async function assistLoop() {
  let expiredAt = 0;
  while (!stopping) {
    if (Date.now() - expiredAt > 30000) {
      expiredAt = Date.now();
      await expireAssistSessions().catch((error: unknown) =>
        console.error("Assist expiry failed:", error),
      );
    }
    const taskId = await claimRemoteAssist().catch((error: unknown) => {
      console.error("Assist claim failed:", error);
      return null;
    });
    if (!taskId) {
      await gate.rest(3000);
      continue;
    }
    gate.begin();
    const session = remoteSession(taskId);
    try {
      await runTask(await sharedBrowser(), taskId, {
        assist: session.help,
        onContext: (context) => session.attach(context),
      });
    } catch (error) {
      console.error(`Assist ${taskId} crashed:`, error);
      await recordResult(
        taskId,
        0,
        {
          outcome: {
            kind: "error",
            message: error instanceof Error ? error.message : "crashed",
          },
          log: [],
          proof: null,
        },
        new Date(),
        { assist: true },
      ).catch(() => undefined);
    } finally {
      const task = await db.directoryTask
        .findUnique({ where: { id: taskId }, select: { status: true } })
        .catch(() => null);
      await session.finish(task?.status ?? "interrupted");
      gate.end();
    }
  }
}

async function housekeeping() {
  while (!stopping) {
    await sweep().catch((error: unknown) =>
      console.error("Sweep failed:", error),
    );
    await checkLiveListings().catch((error: unknown) =>
      console.error("Live check failed:", error),
    );
    // Order emails (e.g. "submissions finished") go out now, not at the
    // web app's daily cron. Without a sender they would be marked skipped
    // for good, so leave them to the web app.
    if (notificationSender())
      await deliverPendingEmails().catch((error: unknown) =>
        console.error("Email delivery failed:", error),
      );
    gate.wakeAt(
      await nextDueAt().catch((error: unknown) => {
        console.error("Next due time failed:", error);
        // Look again in half an hour rather than sleeping the full wait.
        return Date.now() + 30 * 60_000;
      }),
    );
    await gate.rest(60000);
  }
}

/** Settings the worker runs without, but not well: say so in the logs. */
function checkSettings() {
  const missing = (names: string[], effect: string) => {
    const unset = names.filter((name) => !process.env[name]?.trim());
    if (unset.length) console.warn(`Not set: ${unset.join(", ")}. ${effect}`);
  };
  missing(
    ["INBOUND_EMAIL_DOMAIN"],
    "Directories wait until each customer connects an email.",
  );
  missing(
    ["NEXT_PUBLIC_APP_URL"],
    "Links in order emails would point to localhost.",
  );
  if (!notificationSender())
    console.warn(
      "Not set: AUTH_EMAIL_FROM (or NOTIFY_EMAIL_FROM). Order emails are left to the web app.",
    );
  else
    missing(
      ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"],
      "Order emails can't be sent.",
    );
}

async function main() {
  if (!process.env.OPENAI_API_KEY) throw new Error("Set OPENAI_API_KEY.");
  checkSettings();
  console.log(`Synced ${await syncSubmissionSites()} directories.`);
  await sharedBrowser();
  // Railway (and most hosts) give a PORT when the service has a domain.
  const port = Number(process.env.PORT);
  const secret = process.env.WORKER_WAKE_SECRET?.trim();
  const wakeServer =
    port && secret && secret.length >= 16
      ? await startWakeServer({ port, secret, onWake: () => gate.wake() })
      : null;
  if (wakeServer) console.log(`Wake endpoint listening on port ${port}.`);
  else
    console.warn(
      "Not set: PORT and WORKER_WAKE_SECRET (16+ characters). The worker can't be woken early: new work waits up to 6 hours when it's idle.",
    );
  const stop = () => {
    stopping = true;
    console.log("Stopping after the current tasks…");
    gate.wake();
    wakeServer?.close();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  await Promise.all([
    housekeeping(),
    assistLoop(),
    ...Array.from({ length: concurrency }, () => slot()),
  ]);
  await (await sharedBrowser()).close();
  await db.$disconnect();
}

if (process.argv[1]?.endsWith("main.ts")) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
