import { wakeWorker } from "~/server/worker-wake";
import { z } from "zod";
import { db } from "~/server/db";

/**
 * Remote assist: an admin passes a directory's human check from the admin
 * page, on any device. The worker runs the agent and streams its browser
 * here (AssistSession.frame); the admin's taps and typing go back as
 * AssistInput rows the worker replays. See src/worker/remote.ts.
 */

/** The worker's browser viewport, which frames and taps are measured in. */
export const ASSIST_VIEWPORT = { width: 1280, height: 900 } as const;

/** Keys the admin page can press in the worker's browser. */
export const ASSIST_KEYS = [
  "Enter",
  "Tab",
  "Backspace",
  "Escape",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
] as const;

export const assistInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("click"),
    x: z.number().int().min(0).max(ASSIST_VIEWPORT.width),
    y: z.number().int().min(0).max(ASSIST_VIEWPORT.height),
  }),
  z.object({ kind: z.literal("type"), text: z.string().min(1).max(500) }),
  z.object({ kind: z.literal("key"), text: z.enum(ASSIST_KEYS) }),
  z.object({
    kind: z.literal("scroll"),
    y: z.number().int().min(-3000).max(3000),
  }),
  z.object({ kind: z.literal("done") }),
  z.object({ kind: z.literal("skip") }),
]);
export type AssistInputData = z.infer<typeof assistInput>;

/** States in which the worker is (or will be) on it. */
const ACTIVE = ["requested", "working", "waiting"];

const waitingWhere = () => ({
  status: "needs_manual",
  reason: "human_check",
  order: { status: "paid" },
});

/** Directories waiting for a person: earliest paid order first. */
export async function assistQueue(limit = 50) {
  return db.directoryTask.findMany({
    where: waitingWhere(),
    orderBy: [
      { order: { paidAt: "asc" } },
      { updatedAt: "asc" },
      { id: "asc" },
    ],
    take: limit,
    select: {
      id: true,
      siteDomain: true,
      order: { select: { name: true } },
    },
  });
}

export type StartResult =
  | { ok: true }
  | { ok: false; error: string; status: number };

/**
 * Asks the worker to run this directory with the admin watching. Opening the
 * page again for a session already under way just carries on with it.
 */
export async function startAssist(
  adminId: string,
  taskId: string,
  now = new Date(),
): Promise<StartResult> {
  const task = await db.directoryTask.findUnique({
    where: { id: taskId },
    select: {
      status: true,
      reason: true,
      order: { select: { status: true } },
      assist: { select: { state: true } },
    },
  });
  if (!task) return { ok: false, error: "Not found.", status: 404 };
  if (task.assist && ACTIVE.includes(task.assist.state)) {
    await db.assistSession.update({
      where: { taskId },
      data: { viewerAt: now },
    });
    return { ok: true };
  }
  const waiting =
    task.status === "needs_manual" &&
    task.reason === "human_check" &&
    task.order.status === "paid";
  if (!waiting)
    return {
      ok: false,
      status: 409,
      error:
        task.status === "running"
          ? "The agent is working on this directory right now."
          : "This directory isn’t waiting for a human check any more.",
    };
  const fresh = {
    adminId,
    state: "requested",
    kind: null,
    note: null,
    result: null,
    frame: null,
    frameAt: null,
    pageUrl: null,
    viewerAt: now,
  };
  await db.$transaction([
    db.assistInput.deleteMany({ where: { taskId } }),
    db.assistSession.upsert({
      where: { taskId },
      create: { taskId, ...fresh },
      update: fresh,
    }),
  ]);
  // The worker picks the request up within seconds, even when idle.
  await wakeWorker();
  return { ok: true };
}

/**
 * What the admin page shows. Counts as the admin still watching. The frame
 * comes only when it's newer than the one the page has.
 */
export async function assistView(taskId: string, since: Date | null) {
  const now = new Date();
  const session = await db.assistSession
    .update({
      where: { taskId },
      data: { viewerAt: now },
      select: {
        state: true,
        kind: true,
        note: true,
        result: true,
        frameAt: true,
        pageUrl: true,
        task: {
          select: {
            siteDomain: true,
            status: true,
            order: { select: { name: true } },
          },
        },
      },
    })
    .catch(() => null);
  if (!session) return null;
  const fresh =
    session.frameAt && (!since || session.frameAt.getTime() > since.getTime());
  const frame = fresh
    ? ((
        await db.assistSession.findUnique({
          where: { taskId },
          select: { frame: true },
        })
      )?.frame ?? null)
    : null;
  const next =
    session.state === "finished"
      ? ((
          await db.directoryTask.findFirst({
            where: { ...waitingWhere(), id: { not: taskId } },
            orderBy: [
              { order: { paidAt: "asc" } },
              { updatedAt: "asc" },
              { id: "asc" },
            ],
            select: { id: true },
          })
        )?.id ?? null)
      : null;
  return {
    state: session.state,
    kind: session.kind,
    note: session.note,
    result: session.result,
    pageUrl: session.pageUrl,
    frameAt: session.frameAt?.toISOString() ?? null,
    frame,
    site: session.task.siteDomain,
    product: session.task.order.name,
    next,
  };
}
export type AssistView = NonNullable<Awaited<ReturnType<typeof assistView>>>;

/** Passes the admin's input to the worker, only while it's their turn. */
export async function sendAssistInput(taskId: string, input: AssistInputData) {
  const session = await db.assistSession.findUnique({
    where: { taskId },
    select: { state: true },
  });
  if (session?.state !== "waiting") return false;
  await db.assistInput.create({
    data: {
      taskId,
      kind: input.kind,
      x: "x" in input ? input.x : null,
      y: "y" in input ? input.y : null,
      text: "text" in input ? input.text : null,
    },
  });
  return true;
}
