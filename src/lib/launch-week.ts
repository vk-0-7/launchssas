export const WEEK_MS = 7 * 86400000;
export function launchWeek(value: Date | string | number = new Date()) {
  const date = new Date(value);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.getTime();
}
export function weekLabel(value: number) {
  const thursday = new Date(value + 3 * 86400000);
  const year = thursday.getUTCFullYear();
  const first = launchWeek(new Date(Date.UTC(year, 0, 4)));
  return `Week ${1 + Math.round((value - first) / WEEK_MS)}`;
}
export function isInLaunchWeek(value: Date | string | null, week: number) {
  return value !== null && launchWeek(value) === week;
}
