/**
 * The directory submission worker. Run it on a server with a browser:
 *   pnpm worker
 * It needs DATABASE_URL, OPENAI_API_KEY and the same AUTH_SECRET (or
 * DIRECTORY_SECRET_KEY) as the web app. See README "Directory submissions".
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser } from "playwright-core";
import sharp from "sharp";
import { db } from "~/server/db";
import { deliverPendingEmails } from "~/server/email-notifications";
import { directoryMail } from "~/server/directory/inbox";
import { newPassword, open, seal } from "~/server/directory/secret-box";
import { syncSubmissionSites, trackedUrl } from "~/server/directory/sites";
import { runAgent } from "./agent";
import { openAIModel } from "./openai";
import {
  checkLiveListings,
  claimTask,
  loadJob,
  recordResult,
  sweep,
} from "./queue";

const concurrency = Math.max(1, Number(process.env.WORKER_CONCURRENCY ?? 2));
let stopping = false;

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

export async function runTask(browser: Browser, taskId: string) {
  const { task, order, site, email, emailConnected } = await loadJob(taskId);
  const details = order.details as Record<string, string>;
  const dir = await mkdtemp(join(tmpdir(), "lms-task-"));
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "en-US",
  });
  context.setDefaultTimeout(15000);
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
          pricing: details.pricing ?? "",
          tags: details.tags ?? "",
          twitter: details.twitter ?? "",
          makerName: details.makerName ?? "",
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
      },
      openAIModel({
        apiKey: process.env.OPENAI_API_KEY!,
        model:
          process.env.OPENAI_AGENT_MODEL ??
          process.env.OPENAI_EXTRACTION_MODEL ??
          "gpt-6-luna",
      }),
    );
    await recordResult(taskId, task.attempts, result);
    console.log(
      `${site.domain} for ${order.id}: ${result.outcome.kind}${"reason" in result.outcome ? " " + result.outcome.reason : ""}`,
    );
  } finally {
    await context.close().catch(() => undefined);
    await rm(dir, { recursive: true, force: true });
  }
}

async function slot(browser: Browser) {
  while (!stopping) {
    const taskId = await claimTask().catch((error: unknown) => {
      console.error("Claim failed:", error);
      return null;
    });
    if (!taskId) {
      await new Promise((r) => setTimeout(r, 15000));
      continue;
    }
    await runTask(browser, taskId).catch(async (error: unknown) => {
      console.error(`Task ${taskId} crashed:`, error);
      const task = await db.directoryTask.findUnique({
        where: { id: taskId },
        select: { attempts: true },
      });
      await recordResult(taskId, task?.attempts ?? 99, {
        outcome: {
          kind: "error",
          message: error instanceof Error ? error.message : "crashed",
        },
        log: [],
        proof: null,
      }).catch(() => undefined);
    });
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
    // web app's daily cron.
    await deliverPendingEmails().catch((error: unknown) =>
      console.error("Email delivery failed:", error),
    );
    await new Promise((r) => setTimeout(r, 60000));
  }
}

async function main() {
  if (!process.env.OPENAI_API_KEY) throw new Error("Set OPENAI_API_KEY.");
  console.log(`Synced ${await syncSubmissionSites()} directories.`);
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
  });
  const stop = () => {
    stopping = true;
    console.log("Stopping after the current tasks…");
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  await Promise.all([
    housekeeping(),
    ...Array.from({ length: concurrency }, () => slot(browser)),
  ]);
  await browser.close();
  await db.$disconnect();
}

if (process.argv[1]?.endsWith("main.ts")) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
