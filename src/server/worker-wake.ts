import { env } from "~/env";

/**
 * Tells the submission worker there's new work (an order paid, an email
 * connected, a directory to retry, an admin opening a CAPTCHA), so it starts
 * now even if it's idle. Without WORKER_URL and WORKER_WAKE_SECRET it does
 * nothing and the worker finds the work on its own within 30 minutes. Never
 * throws and never waits more than a couple of seconds.
 */
export async function wakeWorker(fetcher: typeof fetch = fetch) {
  const url = env.WORKER_URL;
  const secret = env.WORKER_WAKE_SECRET;
  if (!url || !secret) return false;
  try {
    const response = await fetcher(new URL("/wake", url), {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok)
      console.error(`Waking the worker failed: HTTP ${response.status}`);
    return response.ok;
  } catch (error) {
    console.error(
      `Waking the worker failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return false;
  }
}
