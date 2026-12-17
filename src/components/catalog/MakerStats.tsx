import type { LaunchStats } from "~/server/stats";
import { StatChart } from "./StatChart";

const number = (value: number) => value.toLocaleString("en-US");

/** The maker's private view and click numbers for their launch. */
export function MakerStats({
  stats,
  upvotes,
}: {
  stats: LaunchStats;
  upvotes: number;
}) {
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
      <StatChart days={stats.days} />
    </section>
  );
}
