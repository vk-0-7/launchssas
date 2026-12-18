import DodoPayments from "dodopayments";
import { z } from "zod";
import { env } from "~/env";

export const dodoURL = z.url({
  protocol: /^https$/,
  hostname: /^(?:[a-z0-9-]+\.)*dodopayments\.com$/i,
});
export function dodo() {
  return new DodoPayments({
    bearerToken: env.DODO_PAYMENTS_API_KEY,
    environment: env.DODO_PAYMENTS_ENVIRONMENT,
    webhookKey: env.DODO_PAYMENTS_WEBHOOK_KEY,
    maxRetries: 0,
    timeout: 12000,
  });
}
export type DodoCheckout = {
  productId: string;
  priceCents: number;
  interval?: "week" | "month" | "year";
  email: string;
  name: string;
  metadata: Record<string, string>;
  returnPath: string;
  cancelPath: string;
};
export async function createDodoCheckout(input: DodoCheckout) {
  const client = dodo();
  const product = await client.products.retrieve(input.productId);
  const price = product.price;
  if (
    price.currency !== "USD" ||
    !("price" in price) ||
    price.price !== input.priceCents ||
    (input.interval
      ? price.type !== "recurring_price" ||
        price.payment_frequency_interval.toLowerCase() !== input.interval ||
        price.payment_frequency_count !== 1 ||
        !!price.trial_period_days
      : price.type !== "one_time_price")
  )
    throw new Error("Dodo product price or billing interval does not match.");
  const checkout = await client.checkoutSessions.create({
    product_cart: [{ product_id: input.productId, quantity: 1 }],
    customer: { email: input.email, name: input.name },
    metadata: input.metadata,
    return_url: new URL(input.returnPath, env.NEXT_PUBLIC_APP_URL).href,
    cancel_url: new URL(input.cancelPath, env.NEXT_PUBLIC_APP_URL).href,
    feature_flags: {
      // Coupon codes are created in the Dodo dashboard.
      allow_discount_code: true,
      allow_currency_selection: false,
      allow_customer_editing_email: false,
    },
    ...(input.interval ? { subscription_data: { trial_period_days: 0 } } : {}),
  });
  return z
    .object({ checkout_url: dodoURL, session_id: z.string().min(1) })
    .parse(checkout);
}
