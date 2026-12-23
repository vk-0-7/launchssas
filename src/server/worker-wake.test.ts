import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
vi.mock("~/env", () => ({ env }));
import { wakeWorker } from "./worker-wake";

beforeEach(() => {
  delete env.WORKER_URL;
  delete env.WORKER_WAKE_SECRET;
});

describe("waking the worker", () => {
  it("does nothing until it's set up", async () => {
    const fetcher = vi.fn();
    expect(await wakeWorker(fetcher)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("calls the worker with the secret, and never throws", async () => {
    env.WORKER_URL = "https://worker.example.com";
    env.WORKER_WAKE_SECRET = "k".repeat(32);
    const fetcher = vi.fn((_url: URL, _init: RequestInit) =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    expect(await wakeWorker(fetcher as unknown as typeof fetch)).toBe(true);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe("https://worker.example.com/wake");
    expect(init).toMatchObject({
      method: "POST",
      headers: { Authorization: "Bearer " + "k".repeat(32) },
    });

    const errors = vi.spyOn(console, "error").mockReturnValue(undefined);
    const down = vi.fn(() => Promise.reject(new Error("ECONNREFUSED")));
    expect(await wakeWorker(down as unknown as typeof fetch)).toBe(false);
    expect(down).toHaveBeenCalledTimes(2);
    expect(errors).toHaveBeenCalledOnce();
    // A worker that was restarting answers the second time.
    const restarting = vi
      .fn()
      .mockRejectedValueOnce(new Error("ECONNRESET"))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await wakeWorker(restarting as unknown as typeof fetch)).toBe(true);
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });
});
