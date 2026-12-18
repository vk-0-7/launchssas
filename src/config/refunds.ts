import { LAUNCH_PLANS } from "./pricing";

/**
 * Refund policy numbers. /refund-policy and the admin refund tools both read
 * these; change the page's wording with them.
 */
export const REFUND_WINDOW_DAYS = 14;

/** The launch share of a Premium + directories payment. */
export const BUNDLE_LAUNCH_CENTS = LAUNCH_PLANS.Premium.cents;
