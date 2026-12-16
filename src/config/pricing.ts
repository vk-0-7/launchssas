// TODO: final ListMySaaS plans and prices (placeholder values below).
export type BillingInterval = "monthly" | "yearly";
export type PlanSlug = "starter" | "growth";

export const pricingPlans = [
  {
    name: "Starter",
    slug: "starter" as const,
    monthlyPrice: 39,
    yearlyPrice: 348,
    yearlyMonthlyPrice: 29,
    popular: false,
    description: "For founders launching their first product.",
    features: [
      "100 directory submissions",
      "AI-written listing copy",
      "Live listing status report",
      "Backlink tracking",
    ],
  },
  {
    name: "Growth",
    slug: "growth" as const,
    monthlyPrice: 79,
    yearlyPrice: 708,
    yearlyMonthlyPrice: 59,
    description: "For teams that want maximum reach.",
    popular: true,
    features: [
      "250+ directory submissions",
      "Everything in Starter",
      "Launch platform submissions",
      "Priority support",
    ],
  },
] as const;

export const YEARLY_SAVINGS_PERCENT = 25;
