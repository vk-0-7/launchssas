import { db } from "~/server/db";
import { moveProof, removeObjects } from "~/server/storage";

/**
 * Moves proof screenshots still held in the database (as data URLs) to R2,
 * a few at a time. Each row changes only after R2 confirms it holds every
 * byte, and only if the row still holds the same image (the worker may have
 * stored a newer one meanwhile). Safe to stop and run again.
 */
export async function moveInlineProofs({
  dryRun = false,
  batch = 10,
  log = console.log,
}: {
  dryRun?: boolean;
  batch?: number;
  log?: (line: string) => void;
} = {}) {
  const done = { moved: 0, bytes: 0, changed: 0, skipped: 0, failed: 0 };
  let cursor = "";
  for (;;) {
    const rows = await db.directoryTask.findMany({
      where: { id: { gt: cursor }, proof: { startsWith: "data:" } },
      orderBy: { id: "asc" },
      take: batch,
      select: { id: true, orderId: true, proof: true },
    });
    if (!rows.length) break;
    cursor = rows.at(-1)!.id;
    if (dryRun) {
      done.moved += rows.length;
      done.bytes += rows.reduce((sum, row) => sum + row.proof!.length, 0);
      continue;
    }
    await Promise.all(
      rows.map(async (row) => {
        try {
          const moved = await moveProof(row.orderId, row.id, row.proof);
          if (!moved) {
            done.skipped++;
            return;
          }
          const { count } = await db.directoryTask.updateMany({
            where: { id: row.id, proof: row.proof },
            data: { proof: moved.ref },
          });
          if (count) {
            done.moved++;
            done.bytes += moved.bytes;
            return;
          }
          done.changed++;
          const now = await db.directoryTask.findUnique({
            where: { id: row.id },
            select: { proof: true },
          });
          if (now?.proof !== moved.ref) await removeObjects([moved.key]);
        } catch (error) {
          done.failed++;
          log(
            `${row.id}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }),
    );
    log(
      `… ${done.moved} moved (${(done.bytes / 1e6).toFixed(1)} MB), ${done.failed} failed`,
    );
  }
  return done;
}
