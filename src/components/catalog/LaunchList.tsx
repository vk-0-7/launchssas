import Image from "next/image";
import Link from "next/link";
import { RiChat3Line, RiVerifiedBadgeFill } from "react-icons/ri";
import { launchWeek, weekLabel } from "~/lib/launch-week";
import type { LaunchRow } from "~/server/listings";

/** A list of launches for the public list pages (categories, top, winners). */
export function LaunchList({
  rows,
  ranked = false,
  empty = "No launches here yet.",
}: {
  rows: LaunchRow[];
  ranked?: boolean;
  empty?: string;
}) {
  if (!rows.length) return <p className="launch-list-empty">{empty}</p>;
  return (
    <ol className={ranked ? "maker-launches ranked" : "maker-launches"}>
      {rows.map((row, index) => (
        <li key={row.id}>
          <Link href={`/products/${row.id}`}>
            {ranked && <span className="launch-rank">{index + 1}</span>}
            <Image src={row.logo} alt="" width={52} height={52} unoptimized />
            <span>
              <strong>
                {row.name}
                {row.featured && (
                  <RiVerifiedBadgeFill aria-label="Featured launch" />
                )}
              </strong>
              <small>{row.tagline}</small>
              <small>
                {row.category}
                {row.launchedAt &&
                  ` · ${weekLabel(launchWeek(row.launchedAt))}, ${row.launchedAt.getUTCFullYear()}`}
              </small>
            </span>
            <span className="maker-launch-stats">
              <b>▲ {row.score.toLocaleString("en-US")}</b>
              <small>
                <RiChat3Line aria-hidden="true" /> {row.comments}
              </small>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
