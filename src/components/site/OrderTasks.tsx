"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Task = {
  id: string;
  site: string;
  domain: string;
  group: "progress" | "review" | "live" | "failed";
  status: string;
  reason: string | null;
  note: string | null;
  listingUrl: string | null;
  updatedAt: string;
};

const LABELS = {
  live: "Live",
  review: "In review",
  progress: "In progress",
  failed: "Couldn’t list",
} as const;
const COLORS = {
  live: "bg-emerald-50 text-emerald-700",
  review: "bg-sky-50 text-sky-700",
  progress: "bg-[#f3f4f6] text-[#4b5160]",
  failed: "bg-rose-50 text-rose-700",
} as const;

/** The per-directory list, filterable by status. */
export function OrderTasks({ tasks }: { tasks: Task[] }) {
  const [filter, setFilter] = useState<"" | Task["group"]>("");
  const shown = filter ? tasks.filter((task) => task.group === filter) : tasks;
  const order = ["live", "review", "progress", "failed"] as const;
  const sorted = [...shown].sort(
    (a, b) =>
      order.indexOf(a.group) - order.indexOf(b.group) ||
      a.site.localeCompare(b.site),
  );
  return (
    <section className="mt-6" aria-labelledby="directories-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="directories-title" className="text-lg font-bold text-[#232323]">
          Directories
        </h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter">
          {(["", ...order] as const).map((group) => (
            <button
              key={group || "all"}
              type="button"
              aria-pressed={filter === group}
              onClick={() => setFilter(group)}
              className={
                "rounded-full border px-3 py-1 text-sm " +
                (filter === group
                  ? "border-[#232323] bg-[#232323] text-white"
                  : "border-[#d9dbe2] bg-white text-[#4b5160]")
              }
            >
              {group ? LABELS[group] : "All"} (
              {group
                ? tasks.filter((t) => t.group === group).length
                : tasks.length}
              )
            </button>
          ))}
        </div>
      </div>
      <ul className="mt-4 divide-y divide-[#eceef2] rounded-2xl border border-[#e3e5ea] bg-white">
        {sorted.map((task) => (
          <li
            key={task.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="font-semibold text-[#232323]">{task.site}</p>
              <p className="truncate text-xs text-[#5b6272]">
                {task.reason ?? task.note ?? task.domain}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {task.listingUrl && (
                <a
                  className="text-sm text-orange-600"
                  href={task.listingUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  View listing ↗
                </a>
              )}
              <span
                className={
                  "rounded-full px-2.5 py-0.5 text-xs font-semibold " +
                  COLORS[task.group]
                }
              >
                {task.status === "running"
                  ? "Submitting now"
                  : LABELS[task.group]}
              </span>
            </div>
          </li>
        ))}
        {!sorted.length && (
          <li className="px-4 py-6 text-center text-sm text-[#5b6272]">
            Nothing here yet.
          </li>
        )}
      </ul>
    </section>
  );
}

/** Shown after checkout until the payment webhook arrives. */
export function PaymentPending() {
  const router = useRouter();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      if (tries > 30) setSlow(true);
      else router.refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <p className="mt-8 rounded-xl border border-[#e3e5ea] bg-white p-4 text-sm text-[#4b5160]">
      {slow
        ? "We haven’t received your payment confirmation yet. If you completed checkout, refresh this page in a few minutes or contact us."
        : "Confirming your payment… this page updates by itself."}
    </p>
  );
}
