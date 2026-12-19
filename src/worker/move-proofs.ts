/**
 * One-off: moves proof screenshots from the database to Cloudflare R2.
 *
 *   pnpm storage:move-proofs --dry-run   # count only
 *   pnpm storage:move-proofs             # move them
 *   pnpm storage:move-proofs --vacuum    # move, then give the space back
 *
 * Run it after the site and the worker are deployed with the R2 settings,
 * so both can read screenshots from R2.
 */
import { db } from "~/server/db";
import { moveInlineProofs } from "~/server/directory/move-proofs";
import { storageConfigured } from "~/server/storage";

const flags = new Set(process.argv.slice(2));

async function tableSize() {
  const [row] = await db.$queryRaw<{ size: string }[]>`
    SELECT pg_size_pretty(pg_total_relation_size('"lms_directory_task"')) AS size`;
  return row?.size ?? "?";
}

async function main() {
  if (!storageConfigured()) {
    console.error(
      "R2 isn't set up: set R2_ACCOUNT_ID, R2_BUCKET_NAME, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.",
    );
    process.exitCode = 1;
    return;
  }
  const dryRun = flags.has("--dry-run");
  console.log(`Directory tasks table: ${await tableSize()}`);
  const done = await moveInlineProofs({ dryRun });
  console.log(
    dryRun
      ? `Would move ${done.moved} screenshots (${(done.bytes / 1e6).toFixed(1)} MB as stored).`
      : `Moved ${done.moved} screenshots (${(done.bytes / 1e6).toFixed(1)} MB). Changed meanwhile: ${done.changed}. Not JPEG: ${done.skipped}. Failed: ${done.failed}.`,
  );
  if (dryRun || !flags.has("--vacuum")) return;
  const left = await db.directoryTask.count({
    where: { proof: { startsWith: "data:" } },
  });
  if (left) {
    console.log(`${left} still in the database; run again before vacuuming.`);
    return;
  }
  // Rewrites the table without the old images (locks it for a moment).
  await db.$executeRawUnsafe(`VACUUM (FULL, ANALYZE) "lms_directory_task"`);
  console.log(`After vacuum: ${await tableSize()}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
