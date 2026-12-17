import { launchWeek, weekLabel } from "~/lib/launch-week";
import type { ProductFacts } from "~/server/compare";

/** "Freemium · $8/month", or "Not listed". */
export function pricingText(product: ProductFacts) {
  return (
    [product.pricing, product.price].filter(Boolean).join(" · ") || "Not listed"
  );
}

export function platformsText(product: ProductFacts) {
  return product.platforms.join(", ") || "Not listed";
}

/** "4.5 (12 reviews)", or "No reviews yet". */
export function ratingText(product: ProductFacts) {
  if (!product.rating) return "No reviews yet";
  const { average, count } = product.rating;
  return `${average.toFixed(1)} (${count} review${count === 1 ? "" : "s"})`;
}

export function launchedText(product: ProductFacts) {
  if (!product.launchedAt) return "Not launched yet";
  return `${weekLabel(launchWeek(product.launchedAt))}, ${product.launchedAt.getUTCFullYear()}`;
}
