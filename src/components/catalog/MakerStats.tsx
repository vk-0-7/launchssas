import type { LaunchStats } from "~/server/stats";

const short = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const number = (value: number) => value.toLocaleString("en-US");

/** The maker's private view and click numbers for their launch. */
export function MakerStats({
  stats,
  upvotes,
}: {
  stats: LaunchStats;
  upvotes: number;
}) {
  const peak = Math.max(1, ...stats.days.map((day) => day.views));
  const rate = stats.views ? (stats.clicks / stats.views) * 100 : 0;
  const tiles = [
    [
      "Page views",
      number(stats.views),
      `${number(stats.week.views)} in the last 7 days`,
    ],
    [
      "Website clicks",
      number(stats.clicks),
      `${number(stats.week.clicks)} in the last 7 days`,
    ],
    [
      "Click-through",
      `${rate.toFixed(rate && rate < 10 ? 1 : 0)}%`,
      "of views clicked your link",
    ],
    ["Upvotes", number(upvotes), "on this launch"],
  ];
  return (
    <section className="product-tool" id="stats" aria-labelledby="stats-title">
      <h2 id="stats-title">Your launch stats</h2>
      <p>
        Only you can see these. Each visitor counts once a day; your own visits
        don’t count.
      </p>
      <dl className="stat-tiles">
        {tiles.map(([label, value, note]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            <small>{note}</small>
          </div>
        ))}
      </dl>
      <figure className="stat-chart">
        <figcaption>Views and clicks, last 14 days</figcaption>
        <div
          role="img"
          aria-label={stats.days
            .map(
              (day) =>
                `${short.format(new Date(day.day))}: ${day.views} views, ${day.clicks} clicks`,
            )
            .join("; ")}
        >
          {stats.days.map((day) => (
            <span
              key={day.day}
              title={`${short.format(new Date(day.day))}: ${day.views} views, ${day.clicks} clicks`}
            >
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
          <span>{short.format(new Date(stats.days[0]!.day))}</span>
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
    </section>
  );
}
