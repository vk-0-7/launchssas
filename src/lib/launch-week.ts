export const WEEK_MS = 7 * 86400000;
export function launchWeek(value: Date | string | number = new Date()) {
  const date = new Date(value);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.getTime();
}
/** The Monday GetLaunched opened. Weeks are counted from here and never reset. */
export const FIRST_WEEK = Date.UTC(2026, 11, 14);
export function weekLabel(value: number) {
  return `Week ${1 + Math.round((value - FIRST_WEEK) / WEEK_MS)}`;
}
export function isInLaunchWeek(value: Date | string | null, week: number) {
  return value !== null && launchWeek(value) === week;
}
/** How many weeks past the current one the home board lets people browse. */
export const FUTURE_WEEKS = 9;
