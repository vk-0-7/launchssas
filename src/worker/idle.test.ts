import { afterEach, describe, expect, it, vi } from "vitest";
import { idleGate } from "./idle";

afterEach(() => vi.useRealTimers());

const settle = () => vi.advanceTimersByTimeAsync(0);

describe("the worker going quiet", () => {
  it("waits briefly while there's work, then parks every loop on one timer", async () => {
    vi.useFakeTimers();
    const onIdle = vi.fn();
    const gate = idleGate({
      loops: 2,
      activeFor: 60_000,
      idleWait: 1_800_000,
      onIdle,
    });
    // Just started: active, so a short wait.
    let done = false;
    void gate.rest(15_000).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(done).toBe(true);

    // A task running keeps it active however long it takes.
    gate.begin();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(gate.idle()).toBe(false);
    gate.end();
    await vi.advanceTimersByTimeAsync(61_000);
    expect(gate.idle()).toBe(true);

    // Idle: both loops park; the database is let go once, when both are.
    const woke: number[] = [];
    void gate.rest(15_000).then(() => woke.push(1));
    await settle();
    expect(onIdle).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    void gate.rest(3_000).then(() => woke.push(2));
    await settle();
    expect(gate.parked()).toBe(2);
    expect(onIdle).toHaveBeenCalledOnce();
    // One shared timer (started by the first): both check together.
    await vi.advanceTimersByTimeAsync(25 * 60_000 - 1);
    expect(woke).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(woke.sort()).toEqual([1, 2]);
    expect(gate.parked()).toBe(0);
  });

  it("wakes at once when the site says there's work, and stays alert", async () => {
    vi.useFakeTimers();
    const gate = idleGate({ loops: 1, activeFor: 60_000 });
    await vi.advanceTimersByTimeAsync(61_000);
    let woke = false;
    void gate.rest(15_000).then(() => (woke = true));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(woke).toBe(false);
    gate.wake();
    await settle();
    expect(woke).toBe(true);
    expect(gate.idle()).toBe(false);
    // Back to short waits after a wake.
    let again = false;
    void gate.rest(15_000).then(() => (again = true));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(again).toBe(true);
  });

  it("sleeps only until the next retry or check is due", async () => {
    vi.useFakeTimers();
    const hours = 60 * 60_000;
    const gate = idleGate({ loops: 2, activeFor: 60_000, idleWait: 6 * hours });
    await vi.advanceTimersByTimeAsync(61_000);
    // A retry is due in 40 minutes: known before the loops park...
    gate.wakeAt(Date.now() + 40 * 60_000);
    let woke = 0;
    void gate.rest(15_000).then(() => woke++);
    await settle();
    // ...and a sooner one learned while parked moves the timer up.
    gate.wakeAt(Date.now() + 20 * 60_000);
    gate.wakeAt(Date.now() + 30 * 60_000);
    void gate.rest(15_000).then(() => woke++);
    await vi.advanceTimersByTimeAsync(20 * 60_000 - 1);
    expect(woke).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(woke).toBe(2);
    // Once woken, the old due time is forgotten: the next sleep is the full
    // wait.
    await vi.advanceTimersByTimeAsync(61_000);
    void gate.rest(15_000).then(() => woke++);
    await vi.advanceTimersByTimeAsync(6 * hours - 1);
    expect(woke).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(woke).toBe(3);
  });

  it("never spins on a due time already passed", async () => {
    vi.useFakeTimers();
    const gate = idleGate({ loops: 1, activeFor: 60_000, idleWait: 3_600_000 });
    await vi.advanceTimersByTimeAsync(61_000);
    gate.wakeAt(Date.now() - 5_000);
    let woke = false;
    void gate.rest(15_000).then(() => (woke = true));
    await vi.advanceTimersByTimeAsync(59_000);
    expect(woke).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(woke).toBe(true);
  });
});
