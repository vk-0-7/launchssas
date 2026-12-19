import type { MailKind } from "~/lib/directory-mail";

export type TaskGroup = "live" | "review" | "progress" | "failed";
export type OrderTask = {
  id: string;
  site: string;
  domain: string;
  /** The directory needs an account (otherwise it has an open form). */
  account: boolean;
  group: TaskGroup;
  running: boolean;
  /** Where an unfinished directory is: waiting its turn, being retried, or with our team. */
  stage: "queued" | "retry" | "running" | "team" | null;
  /** Waits for the customer to connect an email. */
  needsEmail: boolean;
  reason: string | null;
  listingUrl: string | null;
  proof: boolean;
  checked: boolean;
  submittedAt: string | null;
  liveAt: string | null;
  updatedAt: string;
};
export type InboxState = {
  address: string | null;
  listingEmail: string | null;
  status: string;
  verifySentAt: string | null;
  mail: {
    id: string;
    fromAddress: string;
    subject: string;
    codes: string[];
    receivedAt: string;
  }[];
};
export type OrderMail = {
  id: string;
  from: string;
  site: string | null;
  subject: string;
  text: string;
  receivedAt: string;
  kind: MailKind;
  approved: boolean;
  handled: boolean;
};
export type OrderView = {
  id: string;
  name: string;
  website: string;
  logo: string;
  status: string;
  issue: string | null;
  limit: number;
  free: boolean;
  paidAt: string | null;
  completedAt: string | null;
  /** Server time, so the first render matches in the browser. */
  now: string;
  details: {
    tagline: string;
    description: string;
    tags: string;
    twitter: string;
    makerName: string;
    city: string;
    pricing: string;
    phone: string;
    address: string;
  };
  phoneWanted: number;
  /** Paid orders ahead of this one that are still being submitted. */
  queueAhead: number;
  tasks: OrderTask[];
  inbox: InboxState;
  mailCount: number;
  mail: OrderMail[];
};

export const GROUPS: { key: TaskGroup; label: string; note: string }[] = [
  { key: "live", label: "Live, verified", note: "Found on the directory" },
  {
    key: "review",
    label: "Submitted, in review",
    note: "Waiting to go live",
  },
  { key: "progress", label: "In progress", note: "Still to submit" },
  { key: "failed", label: "Couldn’t list", note: "See why in Listings" },
];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** "51 min ago", "3h ago", "2d ago". */
export function ago(iso: string, now: number) {
  const ms = Math.max(0, now - Date.parse(iso));
  if (ms < MINUTE) return "just now";
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min ago`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h ago`;
  return `${Math.floor(ms / DAY)}d ago`;
}

/** "29h 05m" under two days, then "6d 5h". */
export function duration(ms: number) {
  const left = Math.max(0, ms);
  const hours = Math.floor(left / HOUR);
  return hours < 48
    ? `${hours}h ${String(Math.floor((left % HOUR) / MINUTE)).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** Submitted and live totals over time, at up to 48 even steps. */
export function progressSeries(tasks: OrderTask[], start: number, now: number) {
  const times = (key: "submittedAt" | "liveAt") =>
    tasks.flatMap((task) => (task[key] ? [Date.parse(task[key])] : []));
  const submitted = times("submittedAt");
  const live = times("liveAt");
  const last = Math.max(start, ...submitted, ...live);
  // Don't squash the curve once nothing has happened for a while.
  const end = Math.min(
    now,
    Math.max(last + (last - start) * 0.15, start + HOUR),
  );
  const steps = Math.min(
    48,
    Math.max(2, Math.ceil((end - start) / (HOUR / 2))),
  );
  return Array.from({ length: steps + 1 }, (_, index) => {
    const at = start + ((end - start) * index) / steps;
    return {
      at,
      submitted: submitted.filter((time) => time <= at).length,
      live: live.filter((time) => time <= at).length,
    };
  });
}
