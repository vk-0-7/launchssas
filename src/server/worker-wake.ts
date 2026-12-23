import { env } from "~/env";

/**
 * Tells the submission worker there's new work (an order paid, an email
 * connected, a directory to retry, an admin opening a CAPTCHA), so it starts
 * now even if it's idle. Without WORKER_URL and WORKER_WAKE_SECRET it does
 * nothing and the worker finds the work on its own within 6 hours. Tries
 * twice (the worker may be restarting), never throws and never waits more
 * than a few seconds.
 */
export async function wakeWorker(fetcher: typeof fetch = fetch) {
  const url = env.WORKER_URL;
  const secret = env.WORKER_WAKE_SECRET;
  if (!url || !secret) return false;
  let problem = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 500));
    try {
      const response = await fetcher(new URL("/wake", url), {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(2500),
      });
      if (response.ok) return true;
      problem = `HTTP ${response.status}`;
      // A wrong secret won't be right the second time.
      if (response.status === 401) break;
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
  }
  console.error(`Waking the worker failed: ${problem}`);
  return false;
}
