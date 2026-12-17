"use client";

import { useEffect, useState } from "react";

type WeekOption = {
  week: string;
  label: string;
  dates: string;
  freeLeft: number;
};

/**
 * Lets the maker choose the week their launch goes live. Paid launches can
 * take any week shown; free launches only weeks with a free spot left, and
 * "first open week" takes the earliest.
 */
export function LaunchWeekPicker({
  free,
  value,
  change,
}: {
  free: boolean;
  value: string;
  change: (week: string) => void;
}) {
  const [weeks, setWeeks] = useState<WeekOption[] | null>(null);
  const [perWeek, setPerWeek] = useState(0);

  useEffect(() => {
    let live = true;
    fetch("/api/launch/weeks")
      .then((res) => (res.ok ? res.json() : null))
      .then((result: { weeks: WeekOption[]; freePerWeek: number } | null) => {
        if (!live || !result) return;
        setWeeks(result.weeks);
        setPerWeek(result.freePerWeek);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  // A full week can't be kept when switching to a free launch.
  useEffect(() => {
    if (!free || !value || !weeks) return;
    if (weeks.find((w) => w.week === value)?.freeLeft === 0) change("");
  }, [free, value, weeks, change]);

  const firstOpen = weeks?.find((w) => w.freeLeft > 0);
  const first = free
    ? firstOpen
      ? `First open week (${firstOpen.label} · ${firstOpen.dates})`
      : "First week with a free spot"
    : weeks?.[0]
      ? `This week (${weeks[0].label} · ${weeks[0].dates})`
      : "This week";

  return (
    <section className="lf-fields lf-week">
      <label>
        Launch week
        <select value={value} onChange={(e) => change(e.target.value)}>
          <option value="">{first}</option>
          {(weeks ?? []).slice(free ? 0 : 1).map((w) => {
            const full = free && w.freeLeft === 0;
            return (
              <option key={w.week} value={w.week} disabled={full}>
                {w.label} · {w.dates}
                {free
                  ? full
                    ? " · full"
                    : ` · ${w.freeLeft} free spot${w.freeLeft === 1 ? "" : "s"} left`
                  : ""}
              </option>
            );
          })}
        </select>
        <small>
          {free
            ? `Free launches are limited to ${perWeek || 20} a week. When a week is full, yours goes live in the next one with space.`
            : "Paid launches skip the queue: pick this week or plan ahead up to 8 weeks."}{" "}
          Launches go live at 00:00 UTC on Monday of their week.
        </small>
      </label>
    </section>
  );
}
