import { createHash } from "node:crypto";
import type { BrowserContext, Page } from "playwright-core";
import { db } from "~/server/db";
import type { HumanHelp } from "./agent";
import { snapshot } from "./snapshot";

/**
 * The worker's side of remote assist (see src/server/directory/assist.ts):
 * streams the agent's browser to the admin page and, when a human check is
 * in the way, replays the admin's taps and typing until they press Done.
 */

/** How long the agent waits for the admin at one check. */
const PERSON_TIMEOUT = 10 * 60 * 1000;
/** The admin page polls every second; this long without it, they left. */
const VIEWER_GONE = 2 * 60 * 1000;
/** Frames while the admin watches; slower when nobody is looking. */
const FRAME_WATCHED = 700;
const FRAME_IDLE = 5000;

type Wait = (ms: number) => Promise<void>;
const realWait: Wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function remoteSession(
  taskId: string,
  { wait = realWait, timeoutMs = PERSON_TIMEOUT } = {},
) {
  let context: BrowserContext | null = null;
  /** The page the admin works in while it's their turn. */
  let focus: Page | null = null;
  let stopped = false;
  let lastHash = "";
  let lastFrame = 0;
  let pumping = false;
  let viewerAt = Date.now();

  const current = () =>
    focus && !focus.isClosed()
      ? focus
      : (context
          ?.pages()
          .filter((page) => !page.isClosed())
          .at(-1) ?? null);

  /** Saves a screenshot when the page changed (or as a heartbeat). */
  async function frame(force = false) {
    const page = current();
    if (!page) return;
    const shot = await page
      .screenshot({ type: "jpeg", quality: 55, timeout: 5000 })
      .catch(() => null);
    if (!shot) return;
    const hash = createHash("sha1").update(shot).digest("hex");
    if (!force && hash === lastHash && Date.now() - lastFrame < FRAME_IDLE)
      return;
    lastHash = hash;
    lastFrame = Date.now();
    const session = await db.assistSession
      .update({
        where: { taskId },
        data: {
          frame: "data:image/jpeg;base64," + shot.toString("base64"),
          frameAt: new Date(),
          pageUrl: page.url().slice(0, 500),
        },
        select: { viewerAt: true },
      })
      .catch(() => null);
    if (session) viewerAt = session.viewerAt.getTime();
  }

  async function pump() {
    if (pumping) return;
    pumping = true;
    while (!stopped) {
      await frame().catch(() => undefined);
      const watched = Date.now() - viewerAt < 20000;
      await wait(watched ? FRAME_WATCHED : FRAME_IDLE);
    }
    pumping = false;
  }

  async function setState(data: {
    state: string;
    kind?: string | null;
    note?: string | null;
    result?: string | null;
  }) {
    await db.assistSession
      .update({ where: { taskId }, data })
      .catch(() => undefined);
  }

  /** Replays one input from the admin; true if it ends their turn. */
  async function apply(
    page: Page,
    input: {
      kind: string;
      x: number | null;
      y: number | null;
      text: string | null;
    },
  ): Promise<"cleared" | "skip" | null> {
    switch (input.kind) {
      case "done":
        return "cleared";
      case "skip":
        return "skip";
      case "click":
        if (input.x !== null && input.y !== null)
          await page.mouse.click(input.x, input.y);
        break;
      case "type":
        if (input.text) await page.keyboard.type(input.text, { delay: 30 });
        break;
      case "key":
        if (input.text) await page.keyboard.press(input.text);
        break;
      case "scroll":
        if (input.y !== null) await page.mouse.wheel(0, input.y);
        break;
    }
    return null;
  }

  const help: HumanHelp = async (page, kind, note) => {
    focus = page;
    await db.assistInput.deleteMany({ where: { taskId } });
    // The picture first, so the admin's turn never starts on an old one.
    await frame(true);
    await setState({ state: "waiting", kind, note: note.slice(0, 300) });
    const until = Date.now() + timeoutMs;
    let clearPolls = 0;
    let lastCheck = 0;
    let answer: "cleared" | "skip" | null = null;
    try {
      while (!answer) {
        if (Date.now() > until) answer = "skip";
        else if (Date.now() - viewerAt > VIEWER_GONE) answer = "skip";
        if (answer) break;
        const inputs = await db.assistInput.findMany({
          where: { taskId },
          orderBy: { createdAt: "asc" },
        });
        if (inputs.length) {
          await db.assistInput.deleteMany({
            where: { id: { in: inputs.map((input) => input.id) } },
          });
          for (const input of inputs) {
            answer = await apply(page, input).catch(() => null);
            if (answer) break;
          }
          await wait(300);
          await frame(true);
          continue;
        }
        // A full-page challenge moves on by itself once it's passed.
        if (kind === "page" && Date.now() - lastCheck > 2000) {
          lastCheck = Date.now();
          const snap = await snapshot(page).catch(() => null);
          clearPolls = snap && !snap.humanCheck ? clearPolls + 1 : 0;
          if (clearPolls >= 2) answer = "cleared";
        }
        if (!answer) await wait(300);
      }
    } finally {
      focus = null;
      await setState({ state: "working", kind: null, note: null });
    }
    return answer;
  };

  return {
    help,
    /** The task's browser context, once it exists: start streaming it. */
    attach(next: BrowserContext) {
      context = next;
      void pump();
      // The last picture, before the browser closes.
      return () => frame(true);
    },
    /** The run ended with this task status. */
    async finish(result: string) {
      await frame(true).catch(() => undefined);
      stopped = true;
      await setState({ state: "finished", result, kind: null, note: null });
    },
  };
}
