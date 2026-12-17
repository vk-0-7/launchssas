"use client";
import { useEffect, useRef, useState } from "react";
import { DAY, progressSeries, type OrderTask } from "~/lib/order-view";

const HEIGHT = 300;
const PAD = { top: 16, right: 16, bottom: 30, left: 40 };

/** A round number at or above `value`, for even axis steps. */
function nice(value: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  return (
    [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= value) ?? value
  );
}

export function OrderChart({
  tasks,
  start,
  now,
  timeZone,
}: {
  tasks: OrderTask[];
  start: number;
  now: number;
  timeZone?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(700);
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(260, entry!.contentRect.width)),
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [table]);

  const points = progressSeries(tasks, start, now);
  const last = points.at(-1)!;
  const total = tasks.length;
  const step = Math.max(1, Math.ceil(nice(total / 2)));
  const max = step * (total > step * 2 * 0.95 ? 3 : 2);
  const end = last.at;
  const x = (at: number) =>
    PAD.left +
    ((at - start) / Math.max(1, end - start)) * (width - PAD.left - PAD.right);
  const y = (value: number) =>
    HEIGHT - PAD.bottom - (value / max) * (HEIGHT - PAD.top - PAD.bottom);
  const line = (key: "submitted" | "live") =>
    points
      .map(
        (p, i) =>
          `${i ? "L" : "M"}${x(p.at).toFixed(1)} ${y(p[key]).toFixed(1)}`,
      )
      .join(" ");

  const long = end - start > 3 * DAY;
  const axis = new Intl.DateTimeFormat(
    "en-GB",
    long
      ? { day: "numeric", month: "short", timeZone }
      : { hour: "2-digit", minute: "2-digit", timeZone },
  );
  const full = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
  const tickCount = width < 480 ? 3 : 5;
  const ticks = Array.from(
    { length: tickCount },
    (_, i) => start + ((end - start) * i) / (tickCount - 1),
  );
  const active = hover === null ? null : points[hover];
  const changed = points.filter(
    (p, i) =>
      !i ||
      p.submitted !== points[i - 1]!.submitted ||
      p.live !== points[i - 1]!.live,
  );

  return (
    <section className="od-card od-chart" aria-labelledby="od-chart-title">
      <div className="od-head">
        <div>
          <h2 id="od-chart-title">Submitted over time</h2>
          <p>
            Running totals. Live means we found the listing on the directory.
          </p>
        </div>
        <button
          type="button"
          className="od-link"
          onClick={() => setTable(!table)}
        >
          {table ? "Chart" : "Table"}
        </button>
      </div>
      <p className="od-legend">
        <span data-series="review">
          Submitted <b>{last.submitted}</b>
        </span>
        <span data-series="live">
          Live, verified <b>{last.live}</b>
        </span>
        <span data-series="target">
          Your plan <b>{total}</b>
        </span>
      </p>
      {table ? (
        <div className="od-scroll od-chart-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Submitted</th>
                <th scope="col">Live</th>
              </tr>
            </thead>
            <tbody>
              {changed.reverse().map((p) => (
                <tr key={p.at}>
                  <th scope="row">{full.format(p.at)}</th>
                  <td>{p.submitted}</td>
                  <td>{p.live}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="od-plot" ref={box}>
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`${last.submitted} of ${total} submitted, ${last.live} live`}
            onPointerLeave={() => setHover(null)}
            onPointerMove={(event) => {
              const left = event.currentTarget.getBoundingClientRect().left;
              const share =
                (event.clientX - left - PAD.left) /
                (width - PAD.left - PAD.right);
              setHover(
                Math.round(
                  Math.min(1, Math.max(0, share)) * (points.length - 1),
                ),
              );
            }}
          >
            {Array.from({ length: max / step + 1 }, (_, i) => i * step).map(
              (value) => (
                <g key={value}>
                  <line
                    className="od-grid"
                    x1={PAD.left}
                    x2={width - PAD.right}
                    y1={y(value)}
                    y2={y(value)}
                  />
                  <text x={PAD.left - 10} y={y(value) + 4} textAnchor="end">
                    {value}
                  </text>
                </g>
              ),
            )}
            {ticks.map((at, i) => (
              <text
                key={at}
                x={x(at)}
                y={HEIGHT - 8}
                textAnchor={
                  !i ? "start" : i === ticks.length - 1 ? "end" : "middle"
                }
              >
                {axis.format(at)}
              </text>
            ))}
            <line
              className="od-target"
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(total)}
              y2={y(total)}
            />
            <text className="od-target-label" x={PAD.left + 6} y={y(total) - 8}>
              {total} in your plan
            </text>
            <path
              className="od-area"
              d={`${line("submitted")} L${x(end)} ${y(0)} L${x(start)} ${y(0)} Z`}
            />
            <path
              className="od-line"
              data-series="review"
              d={line("submitted")}
            />
            <path className="od-line" data-series="live" d={line("live")} />
            {active && (
              <line
                className="od-cross"
                x1={x(active.at)}
                x2={x(active.at)}
                y1={PAD.top}
                y2={y(0)}
              />
            )}
            {(["submitted", "live"] as const).map((key) => (
              <circle
                key={key}
                className="od-dot"
                data-series={key === "live" ? "live" : "review"}
                cx={x((active ?? last).at)}
                cy={y((active ?? last)[key])}
                r={5}
              />
            ))}
          </svg>
          {active && (
            <div
              className="od-tip"
              style={{
                left: Math.min(width - 160, Math.max(0, x(active.at) - 75)),
              }}
            >
              <span>{full.format(active.at)}</span>
              <span data-series="review">
                Submitted <b>{active.submitted}</b>
              </span>
              <span data-series="live">
                Live <b>{active.live}</b>
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
