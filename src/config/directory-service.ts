/** One-time directory submission packages, in USD. */
export const DIRECTORY_PLANS = {
  starter: {
    name: "100 directories",
    price: 49,
    directoryCount: 100,
    productEnv: "DODO_DIRECTORY_100_PRODUCT_ID",
  },
  growth: {
    name: "300 directories",
    price: 99,
    directoryCount: 300,
    productEnv: "DODO_DIRECTORY_300_PRODUCT_ID",
  },
} as const;
export const DIRECTORY_PLAN_IDS = ["starter", "growth"] as const;
export type DirectoryPlan = (typeof DIRECTORY_PLAN_IDS)[number];
