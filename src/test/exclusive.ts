import { mkdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const STALE_MS = 5 * 60_000;

/**
 * Holds a lock shared by test files in other workers, so integration tests
 * that rewrite the same table (e.g. the submission sites) don't run at once.
 * Returns the release function.
 */
export async function exclusive(name: string) {
  const dir = join(tmpdir(), `lms-test-lock-${name}`);
  for (;;) {
    try {
      await mkdir(dir);
      return () => rm(dir, { recursive: true, force: true });
    } catch {
      // A crashed run can leave the lock behind: take it over when stale.
      const held = await stat(dir).catch(() => null);
      if (held && Date.now() - held.mtimeMs > STALE_MS)
        await rm(dir, { recursive: true, force: true });
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}
