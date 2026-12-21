/** One-time directory submission packages, in USD. */
export const DIRECTORY_PLANS = {
  starter: {
    name: "100 directories",
    price: 49,
    directoryCount: 100,
    productEnv: "DODO_DIRECTORY_100_PRODUCT_ID",
  },
  growth: {
    name: "250 directories",
    price: 99,
    directoryCount: 250,
    productEnv: "DODO_DIRECTORY_300_PRODUCT_ID",
  },
} as const;
export const DIRECTORY_PLAN_IDS = ["starter", "growth"] as const;
export type DirectoryPlan = (typeof DIRECTORY_PLAN_IDS)[number];

/**
 * The free gift: directories with an open form only, so the customer never
 * has to connect an email. One per account; it can be upgraded to a paid
 * plan from its dashboard, which adds that plan's directories on top.
 */
export const FREE_DIRECTORY_PLAN = {
  name: "20 directories",
  price: 0,
  directoryCount: 20,
} as const;
/** Free orders a day, across everyone, to cap what the gift costs. */
export const FREE_DIRECTORY_DAILY_CAP = 100;

export const ORDER_PLANS = {
  free: FREE_DIRECTORY_PLAN,
  ...DIRECTORY_PLANS,
} as const;
export const ORDER_PLAN_IDS = ["free", ...DIRECTORY_PLAN_IDS] as const;
export type OrderPlan = (typeof ORDER_PLAN_IDS)[number];
