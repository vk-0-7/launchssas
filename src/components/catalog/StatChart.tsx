const short = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
type Day = { day: string; views: number; clicks: number };
const text = (day: Day) =>
  `${short.format(new Date(day.day))}: ${day.views} views, ${day.clicks} clicks`;

/** Daily views as bars, with the part that clicked through filled in. */
export function StatChart({ days }: { days: Day[] }) {
  const peak = Math.max(1, ...days.map((day) => day.views));
  return (
    <figure className="stat-chart">
      <figcaption>
        Views and clicks, last {days.length} days
        <span>
          Busiest day:{" "}
          {peak === 1 && !days.some((d) => d.views)
            ? 0
            : peak.toLocaleString("en-US")}{" "}
          views
        </span>
      </figcaption>
      <div role="img" aria-label={days.map(text).join("; ")}>
        {days.map((day) => (
          <span key={day.day} data-tip={text(day)}>
            <i style={{ height: `${(day.views / peak) * 100}%` }}>
              <b
                style={{
                  height: day.views
                    ? `${(Math.min(day.clicks, day.views) / day.views) * 100}%`
                    : 0,
                }}
              />
            </i>
          </span>
        ))}
      </div>
      <p className="stat-axis">
        <span>{short.format(new Date(days[0]!.day))}</span>
        <span className="stat-legend">
          <span>
            <i /> Views
          </span>
          <span>
            <b /> Clicks
          </span>
        </span>
        <span>Today</span>
      </p>
    </figure>
  );
}
