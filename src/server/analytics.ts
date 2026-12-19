import { track } from "@vercel/analytics/server";

/**
 * Server-side events for Vercel Web Analytics, e.g. a payment confirmed by a
 * webhook. Does nothing off Vercel, and never throws: analytics must not fail
 * a webhook.
 */
export type ServerAnalyticsEvent =
  | "Purchase: launch"
  | "Purchase: directories"
  | "Purchase: ad"
  | "Ad renewed"
  | "Free directories claimed"
  | "Purchase: directory upgrade"
  | "Sign in"
  | "Sign up";

export async function trackServerEvent(
  name: ServerAnalyticsEvent,
  properties?: Record<string, string | number | boolean>,
) {
  if (!process.env.VERCEL) return;
  try {
    await track(name, properties);
  } catch (error) {
    console.error("Vercel Analytics event failed.", error);
  }
}
