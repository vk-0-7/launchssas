"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AssistView } from "~/server/directory/assist";

/** The worker's viewport: taps are sent in these pixels. */
const WIDTH = 1280;
const HEIGHT = 900;

const RESULTS: Record<string, string> = {
  submitted: "Submitted. It’s in the directory’s review.",
  live: "Listed: the product page is live.",
  needs_manual:
    "Not submitted: it’s still behind its check and back on the list.",
  queued: "Waiting for the customer to connect their email.",
  failed: "The directory couldn’t list it.",
  replaced: "The directory couldn’t list it: swapped for another.",
  abandoned: "Stopped: this page was closed or the directory moved on.",
  interrupted: "The worker stopped. It goes back on the list.",
};

const KEYS = [
  ["Enter", "Enter"],
  ["Tab", "Tab"],
  ["Backspace", "⌫"],
  ["Escape", "Esc"],
] as const;

type Input =
  | { kind: "click"; x: number; y: number }
  | { kind: "type"; text: string }
  | { kind: "key"; text: string }
  | { kind: "scroll"; y: number }
  | { kind: "done" }
  | { kind: "skip" };

export function AssistConsole({ taskId }: { taskId: string }) {
  const [view, setView] = useState<AssistView | null>(null);
  const [frame, setFrame] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [tap, setTap] = useState<{ x: number; y: number } | null>(null);
  /** Full-size picture in a scrolling box, for small screens. */
  const [zoom, setZoom] = useState(false);
  const frameAt = useRef<string | null>(null);
  const state = useRef<string>("");
  const url = `/api/admin/assist/${taskId}`;

  // Start (or rejoin) the session, then follow it every second.
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      const response = await fetch(
        url +
          (frameAt.current
            ? "?since=" + encodeURIComponent(frameAt.current)
            : ""),
        { cache: "no-store" },
      ).catch(() => null);
      if (stopped) return;
      if (response?.ok) {
        const next = (await response.json()) as AssistView;
        if (next.frame) {
          setFrame(next.frame);
          frameAt.current = next.frameAt;
        }
        if (next.state === "waiting" && state.current !== "waiting") {
          navigator.vibrate?.(200);
          setText("");
        }
        state.current = next.state;
        setView(next);
        document.title =
          next.state === "waiting"
            ? "Your turn · " + next.site
            : next.site + " · Assist";
        if (next.state === "finished") return;
      }
      timer = setTimeout(() => void poll(), 1000);
    };
    void (async () => {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "start" }),
      }).catch(() => null);
      if (stopped) return;
      if (!response?.ok) {
        const result = (await response?.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(result?.error ?? "Couldn’t start. Try again.");
        return;
      }
      void poll();
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [url]);

  const send = useCallback(
    async (input: Input) => {
      setSending(true);
      setError("");
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }).catch(() => null);
      setSending(false);
      if (!response?.ok) {
        const result = (await response?.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(result?.error ?? "That didn’t go through. Try again.");
        return false;
      }
      return true;
    },
    [url],
  );

  const yourTurn = view?.state === "waiting";

  function click(event: React.MouseEvent<HTMLImageElement>) {
    if (!yourTurn) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.round(((event.clientX - box.left) / box.width) * WIDTH);
    const y = Math.round(((event.clientY - box.top) / box.height) * HEIGHT);
    if (x < 0 || y < 0 || x > WIDTH || y > HEIGHT) return;
    setTap({
      x: ((event.clientX - box.left) / box.width) * 100,
      y: ((event.clientY - box.top) / box.height) * 100,
    });
    setTimeout(() => setTap(null), 600);
    void send({ kind: "click", x, y });
  }

  const status = !view
    ? error
      ? ""
      : "Starting…"
    : view.state === "requested"
      ? "Waiting for the worker to pick this up. Usually a few seconds."
      : view.state === "working"
        ? "The agent is working. You’ll be asked when there’s a check."
        : view.state === "waiting"
          ? "Your turn: pass the check in the picture, then press Done."
          : (RESULTS[view.result ?? ""] ?? "Finished.");

  return (
    <div className="assist">
      <div className="assist-head">
        <div>
          <strong>{view?.site ?? "…"}</strong>
          {view && <span className="admin-muted"> for {view.product}</span>}
        </div>
        <p
          className={"assist-status" + (yourTurn ? " turn" : "")}
          role="status"
        >
          {status}
        </p>
        {yourTurn && view.note && (
          <p className="admin-muted assist-note">{view.note}</p>
        )}
        {error && <p className="admin-notice error">{error}</p>}
      </div>

      {yourTurn && (
        <div className="assist-controls">
          <button
            className="admin-button primary"
            disabled={sending}
            onClick={() => void send({ kind: "done" })}
          >
            Done, carry on
          </button>
          <button
            className="admin-button"
            disabled={sending}
            onClick={() => void send({ kind: "skip" })}
          >
            Skip directory
          </button>
          <button
            className="admin-button"
            disabled={sending}
            onClick={() => void send({ kind: "scroll", y: -400 })}
          >
            ↑ Scroll
          </button>
          <button
            className="admin-button"
            disabled={sending}
            onClick={() => void send({ kind: "scroll", y: 400 })}
          >
            ↓ Scroll
          </button>
          <button
            className="admin-button"
            aria-pressed={zoom}
            onClick={() => setZoom(!zoom)}
          >
            {zoom ? "Fit picture" : "Zoom in"}
          </button>
        </div>
      )}

      <div
        className="assist-screen"
        data-turn={yourTurn ? "" : undefined}
        data-zoom={zoom ? "" : undefined}
      >
        <div className="assist-canvas">
          {frame ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={frame}
              alt={"The agent’s browser on " + (view?.site ?? "the directory")}
              width={WIDTH}
              height={HEIGHT}
              onClick={click}
              draggable={false}
            />
          ) : (
            <div className="assist-empty">
              {error ? "" : "The browser view appears here."}
            </div>
          )}
          {tap && (
            <span
              className="assist-tap"
              style={{ left: tap.x + "%", top: tap.y + "%" }}
            />
          )}
        </div>
      </div>
      {view?.pageUrl && <p className="admin-muted">{view.pageUrl}</p>}

      {yourTurn && (
        <form
          className="assist-type"
          onSubmit={(event) => {
            event.preventDefault();
            if (!text) return;
            void send({ kind: "type", text }).then((ok) => ok && setText(""));
          }}
        >
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Tap a field in the picture, then type here"
            maxLength={500}
            autoComplete="off"
            autoCapitalize="off"
          />
          <button className="admin-button" disabled={sending || !text}>
            Type
          </button>
          {KEYS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="admin-button"
              disabled={sending}
              onClick={() => void send({ kind: "key", text: key })}
            >
              {label}
            </button>
          ))}
        </form>
      )}

      {view?.state === "finished" && (
        <p className="assist-controls">
          {view.next ? (
            <Link
              className="admin-button primary"
              href={`/admin/assist/${view.next}`}
            >
              Next directory →
            </Link>
          ) : (
            <span className="admin-muted">No more directories waiting.</span>
          )}
          <Link className="admin-button" href="/admin/assist">
            Back to the list
          </Link>
        </p>
      )}
    </div>
  );
}
