import { env } from "~/env";

export const EARLY_ACCESS_COUPON = "WELCOME01";

export function EarlyAccessOffer() {
  if (env.NEXT_PUBLIC_EARLY_ACCESS_OFFER_ENABLED !== "true") return null;

  return (
    <div
      className="lms-early-access-offer"
      aria-label={`Early access offer: save 20% with code ${EARLY_ACCESS_COUPON}`}
    >
      <span>Early access</span>
      <strong>Save 20%</strong>
      <code>{EARLY_ACCESS_COUPON}</code>
    </div>
  );
}
