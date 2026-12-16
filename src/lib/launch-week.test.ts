import { expect, it } from "vitest";
import { launchWeek, weekLabel, isInLaunchWeek, WEEK_MS } from "./launch-week";
it("uses Monday through Sunday UTC including ISO year boundaries", () => {
  const week = launchWeek("2026-12-16T23:00:00Z");
  expect(new Date(week).toISOString()).toBe("2026-12-14T00:00:00.000Z");
  expect(weekLabel(week)).toBe("Week 51");
  expect(isInLaunchWeek("2026-12-20T23:59:59Z", week)).toBe(true);
  expect(isInLaunchWeek("2026-12-21T00:00:00Z", week)).toBe(false);
  expect(launchWeek("2027-01-01")).toBe(launchWeek("2026-12-28"));
  expect(weekLabel(launchWeek("2027-01-04"))).toBe("Week 1");
  expect(launchWeek("2027-01-04") - launchWeek("2026-12-28")).toBe(WEEK_MS);
});
