import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startWakeServer } from "./wake-server";

let close: (() => void) | undefined;
afterEach(() => close?.());

describe("the worker's wake endpoint", () => {
  it("wakes only with the secret", async () => {
    const onWake = vi.fn();
    const server = await startWakeServer({
      port: 0,
      secret: "s".repeat(32),
      onWake,
    });
    close = () => server.close();
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const wake = (authorization?: string) =>
      fetch(base + "/wake", {
        method: "POST",
        headers: authorization ? { Authorization: authorization } : {},
      });
    expect((await wake()).status).toBe(401);
    expect((await wake("Bearer wrong")).status).toBe(401);
    expect(onWake).not.toHaveBeenCalled();
    expect((await wake("Bearer " + "s".repeat(32))).status).toBe(204);
    expect(onWake).toHaveBeenCalledOnce();
    expect((await fetch(base + "/wake")).status).toBe(404);
    expect(await (await fetch(base + "/health")).text()).toBe("ok");
  });
});
