import { weekLabel } from "~/lib/launch-week";
import { FREE_PER_WEEK, weekOptions } from "~/server/schedule";

export const dynamic = "force-dynamic";

const range = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** The weeks a maker can launch in, with the free spots each has left. */
export async function GET() {
  const weeks = await weekOptions().catch(() => null);
  if (!weeks)
    return Response.json({ error: "Couldn’t load weeks." }, { status: 503 });
  return Response.json({
    freePerWeek: FREE_PER_WEEK,
    weeks: weeks.map(({ week, freeLeft }) => ({
      week: new Date(week).toISOString().slice(0, 10),
      label: weekLabel(week),
      dates: `${range.format(week)} – ${range.format(week + 6 * 86_400_000)}`,
      freeLeft,
    })),
  });
}
