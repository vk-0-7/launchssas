/** Fixed pricing models a maker picks from on the launch form. */
export const PRICING_MODELS = [
  "Free",
  "Freemium",
  "Free trial",
  "Paid",
  "Open source",
] as const;
export type PricingModel = (typeof PRICING_MODELS)[number];

/** Where a product runs. */
export const PLATFORMS = [
  "Web",
  "iOS",
  "Android",
  "Mac",
  "Windows",
  "Linux",
  "Chrome extension",
  "API",
  "Slack",
  "WordPress",
  "Shopify",
  "Figma",
] as const;
export type Platform = (typeof PLATFORMS)[number];

/**
 * Maps whatever a maker typed into the old free-text pricing field onto one
 * of the fixed models, or "" when it can't tell.
 */
export function pricingModelFor(text: string): PricingModel | "" {
  const value = text.trim().toLowerCase();
  if (!value) return "";
  const exact = PRICING_MODELS.find((model) => model.toLowerCase() === value);
  if (exact) return exact;
  if (/open[\s-]?source|\boss\b|mit license/.test(value)) return "Open source";
  if (/freemium|free plan|free tier|free \+|free and paid/.test(value))
    return "Freemium";
  if (value.includes("trial")) return "Free trial";
  if (/^free\b/.test(value)) return "Free";
  if (/paid|\$|€|£|₹|\/\s*mo|month|year|one[\s-]?time|lifetime/.test(value))
    return "Paid";
  return "";
}
