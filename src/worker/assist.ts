/**
 * The assist worker: run it on your own computer to clear directories that
 * wait behind a CAPTCHA or bot check.
 *
 *   pnpm worker:assist                 every order
 *   pnpm worker:assist --order <id>    one order
 *
 * It opens a visible Chrome on your connection, lets the agent fill in each
 * directory, and stops for you whenever a human check is in the way: solve
 * it in the window and press Enter. A real browser on a home connection also
 * meets far fewer checks than the server does.
 *
 * It uses .env.local (the same DATABASE_URL, OPENAI_API_KEY and AUTH_SECRET
 * as the site). Directories nobody clears within 48 hours are swapped for
 * another one by the server worker, as before.
 */
import { execFile } from "node:child_process";
import { createInterface, type Interface } from "node:readline";
import { chromium, type Browser } from "playwright-core";
import { db } from "~/server/db";
import type { HumanHelp } from "./agent";
import { runTask } from "./main";
import { assistBacklog, claimAssistTask, recordResult } from "./queue";
import { snapshot } from "./snapshot";

/** How long the agent waits for you at one check before skipping it. */
const PERSON_TIMEOUT = 10 * 60 * 1000;

let quitting = false;
let current = "";
/** Whoever waits for the next line typed in the terminal. */
let onLine: ((line: string) => void) | null = null;

let terminal: Interface | null = null;
/** True once the run is over, so closing the terminal isn't a stop request. */
let finished = false;

/** Ctrl+C once: finish this directory, then stop. Twice: quit at once. */
const stop = () => {
  if (quitting) {
    console.log(
      "\nStopping now. A directory still open goes back on the list within the hour.",
    );
    process.exit(130);
  }
  quitting = true;
  console.log(
    "\nStopping after this directory (it goes back on the list). Press Ctrl+C again to quit at once.",
  );
  const listener = onLine;
  onLine = null;
  listener?.("q");
};

/** Reads Enter / s / q from you, and Ctrl+C. */
function openTerminal() {
  terminal = createInterface({ input: process.stdin });
  terminal.on("line", (line) => {
    const listener = onLine;
    onLine = null;
    listener?.(line.trim().toLowerCase());
  });
  terminal.on("SIGINT", stop);
  terminal.on("close", () => {
    if (!finished) stop();
  });
}

/** A macOS notification, so a check isn't missed while you're elsewhere. */
function notify(message: string) {
  if (process.platform !== "darwin") return;
  const text = message.replace(/["\\]/g, "");
  execFile(
    "osascript",
    [
      "-e",
      `display notification "${text}" with title "GetLaunched assist" sound name "Glass"`,
    ],
    () => undefined,
  );
}

const WHAT = {
  page: "a “checking your browser” page",
  widget: "a CAPTCHA",
  asked: "a human check the agent can’t pass",
};

/** Hands the browser to you until you pass the check or skip. */
const help: HumanHelp = async (page, kind, note) => {
  if (quitting) return "skip";
  await page.bringToFront().catch(() => undefined);
  console.log(
    `\u0007\n▶ ${current}: ${WHAT[kind]}.\n  ${note.slice(0, 200)}\n  Solve it in the Chrome window, then press Enter here.` +
      `\n  (s + Enter: skip this directory · q + Enter: stop after it)`,
  );
  notify(`${current} needs you: ${WHAT[kind]}`);
  return new Promise((resolve) => {
    let done = false;
    let clearPolls = 0;
    let polling = false;
    const finish = (answer: "cleared" | "skip") => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (poll) clearInterval(poll);
      if (onLine === listen) onLine = null;
      resolve(answer);
    };
    const listen = (line: string) => {
      if (line === "q") quitting = true;
      finish(line === "s" || line === "q" ? "skip" : "cleared");
    };
    onLine = listen;
    const timer = setTimeout(() => {
      console.log("  No answer for 10 minutes: skipping this directory.");
      finish("skip");
    }, PERSON_TIMEOUT);
    // A full-page challenge moves on by itself once it's passed. (A solved
    // CAPTCHA widget stays on the page, so those wait for Enter.)
    const poll =
      kind === "page"
        ? setInterval(() => {
            if (polling || done) return;
            polling = true;
            void snapshot(page)
              .then((snap) => {
                clearPolls = snap.humanCheck ? 0 : clearPolls + 1;
                if (clearPolls >= 2) {
                  console.log("  Passed. Carrying on.");
                  finish("cleared");
                }
              })
              .catch(() => undefined)
              .finally(() => (polling = false));
          }, 2000)
        : null;
  });
};

async function launch(): Promise<Browser> {
  if (process.env.CHROMIUM_PATH)
    return chromium.launch({
      headless: false,
      executablePath: process.env.CHROMIUM_PATH,
    });
  // Your installed Chrome passes far more checks than a bundled Chromium.
  try {
    return await chromium.launch({ headless: false, channel: "chrome" });
  } catch {
    try {
      return await chromium.launch({ headless: false });
    } catch {
      throw new Error(
        "Couldn't open Chrome. Install Google Chrome, or set CHROMIUM_PATH to a Chrome or Chromium binary.",
      );
    }
  }
}

function orderArg() {
  const index = process.argv.indexOf("--order");
  if (index === -1) return null;
  const id = process.argv[index + 1];
  if (!id || !/^[a-z0-9]{1,40}$/i.test(id))
    throw new Error("Use --order <order id>.");
  return id;
}

const RESULT: Record<string, string> = {
  submitted: "✓ Submitted",
  live: "✓ Listed",
  needs_manual: "↩ Back on the list (still behind its check)",
  queued: "… Waiting for the customer to connect their email",
  failed: "✗ Couldn’t list it",
  replaced: "✗ Couldn’t list it: swapped for another directory",
};

async function main() {
  for (const name of ["DATABASE_URL", "OPENAI_API_KEY"])
    if (!process.env[name]?.trim())
      throw new Error(`Set ${name} (in .env.local).`);
  if (!process.stdin.isTTY)
    throw new Error(
      "Run this in a terminal: it waits for you to press Enter at each check.",
    );
  const orderId = orderArg();
  const backlog = await assistBacklog(orderId);
  console.log(
    backlog
      ? `${backlog} ${backlog === 1 ? "directory is" : "directories are"} waiting for a human check${orderId ? " in this order" : ""}.`
      : "No directories are waiting for a human check.",
  );
  if (!backlog) return;
  openTerminal();
  const browser = await launch();
  const seen: string[] = [];
  const tally: Record<string, number> = {};
  try {
    while (!quitting) {
      const taskId = await claimAssistTask(orderId, seen);
      if (!taskId) break;
      // One pass per directory: a skipped one isn't offered again this run.
      seen.push(taskId);
      const task = await db.directoryTask.findUniqueOrThrow({
        where: { id: taskId },
        select: { siteDomain: true, order: { select: { name: true } } },
      });
      current = task.siteDomain;
      console.log(
        `\n[${seen.length}/${backlog}] ${task.siteDomain} for ${task.order.name}…`,
      );
      try {
        await runTask(browser, taskId, { assist: help });
      } catch (error) {
        console.error(
          `  Failed: ${error instanceof Error ? error.message : String(error)}`,
        );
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
      }
      const { status } = await db.directoryTask.findUniqueOrThrow({
        where: { id: taskId },
        select: { status: true },
      });
      console.log("  " + (RESULT[status] ?? status));
      tally[status] = (tally[status] ?? 0) + 1;
    }
  } finally {
    await browser.close().catch(() => undefined);
  }
  const listed = (tally.submitted ?? 0) + (tally.live ?? 0);
  console.log(
    `\nDone: ${listed} submitted, ${tally.needs_manual ?? 0} still waiting, ${(tally.failed ?? 0) + (tally.replaced ?? 0)} couldn’t be listed.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    finished = true;
    terminal?.close();
    await db.$disconnect();
  });
