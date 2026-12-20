/**
 * Lets the worker's loops go quiet when there's nothing to do, so the
 * database (Neon) can scale to zero instead of being woken every few
 * seconds.
 *
 * While there's work (a task ran in the last couple of minutes, or one is
 * running now), each loop waits its usual short interval. Once there's
 * none, every loop parks on one shared timer: they all check together,
 * once per `idleWait`, so the database wakes once rather than once per
 * loop. When every loop is parked, `onIdle` runs (the worker closes its
 * database connections). `wake()` (the web app pinging the worker) ends
 * the wait at once.
 */
export function idleGate({
  loops,
  activeFor = 2 * 60_000,
  idleWait = 30 * 60_000,
  onIdle = () => undefined,
  now = Date.now,
}: {
  loops: number;
  activeFor?: number;
  idleWait?: number;
  onIdle?: () => unknown;
  now?: () => number;
}) {
  let lastWork = now();
  let running = 0;
  let parked = 0;
  let release: () => void = () => undefined;
  let signal = new Promise<void>((resolve) => (release = resolve));
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  /** Lets every waiting loop go now. */
  const fire = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = null;
    const go = release;
    signal = new Promise<void>((resolve) => (release = resolve));
    go();
  };
  const idle = () => running === 0 && now() - lastWork > activeFor;

  return {
    idle,
    /** A loop started a task. */
    begin() {
      running++;
      lastWork = now();
    },
    /** A loop finished its task. */
    end() {
      running = Math.max(0, running - 1);
      lastWork = now();
    },
    /** New work may be waiting: every loop checks now, then stays alert. */
    wake() {
      lastWork = now();
      fire();
    },
    /** How many loops are parked (for tests). */
    parked: () => parked,
    /**
     * Waits before the loop checks again: `activeMs` while there's work,
     * otherwise until the shared idle timer or a wake.
     */
    async rest(activeMs: number) {
      if (!idle()) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            new Promise((resolve) => (timer = setTimeout(resolve, activeMs))),
            signal,
          ]);
        } finally {
          clearTimeout(timer);
        }
        return;
      }
      const wait = signal;
      idleTimer ??= setTimeout(fire, idleWait);
      parked++;
      try {
        if (parked === loops) await onIdle();
        await wait;
      } finally {
        parked--;
      }
    },
  };
}

export type IdleGate = ReturnType<typeof idleGate>;
