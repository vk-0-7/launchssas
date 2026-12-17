import { DIRECTORY_PLANS } from "./directory-service";

/** One-time launch options. Everything we sell is listed in the README. */
export const LAUNCH_PLANS = {
  Free: {
    name: "Free",
    cents: 0,
    description: "A standard listing on the launch board.",
    features: [
      "Product page with upvotes and comments",
      "Goes live in the first week with a free spot",
      "Dofollow link while our badge is on your site",
    ],
  },
  Premium: {
    name: "Premium",
    cents: 499,
    description: "Stand out on the launch board.",
    features: [
      "Listed above free launches",
      "Gold badge",
      "Dofollow link to your website",
      "Pick any launch week, no queue",
    ],
  },
  Bundle: {
    name: `Premium + ${DIRECTORY_PLANS.growth.directoryCount} directories`,
    cents: 9900,
    description: "Launch here and get listed everywhere else.",
    features: [
      "Everything in Premium",
      `We submit you to ${DIRECTORY_PLANS.growth.directoryCount} directories`,
      "Sign-ups, forms and email confirmations done for you",
      "Live status of every listing on your dashboard",
    ],
  },
} as const;
export type LaunchPlan = keyof typeof LAUNCH_PLANS;
export const LAUNCH_PLAN_IDS = ["Free", "Premium", "Bundle"] as const;

/** The directory package included in the Bundle launch. */
export const BUNDLE_DIRECTORY_PLAN = "growth" as const;

export function launchPlanName(plan: string) {
  return plan in LAUNCH_PLANS ? LAUNCH_PLANS[plan as LaunchPlan].name : plan;
}

/** 499 -> "$4.99", 9900 -> "$99". */
export function usd(cents: number) {
  return "$" + (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));
}
