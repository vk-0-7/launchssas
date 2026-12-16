import posthog from "posthog-js";
import {
  getPostHogHost,
  getPostHogUiHost,
  isPostHogEnabled,
} from "~/config/posthog";

let initialized = false;

export function initPostHogClient() {
  if (initialized || typeof window === "undefined" || !isPostHogEnabled()) {
    return posthog;
  }

  initialized = true;

  // Use the reverse proxy in production; hit PostHog directly in local dev.
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN!, {
    api_host:
      process.env.NODE_ENV === "production" ? "/ingest" : getPostHogHost(),
    ui_host: getPostHogUiHost(getPostHogHost()),
    person_profiles: "identified_only",
    capture_pageview: true,
    capture_pageleave: true,
    session_recording: {
      // Keep credentials protected while making ordinary form interactions
      // useful when diagnosing onboarding and editor issues in session replay.
      maskAllInputs: false,
      maskInputOptions: { password: true },
    },
    defaults: "2026-05-30",
  });

  return posthog;
}

/** Capture product-funnel events without making analytics a runtime dependency. */
export function capturePostHogEvent(event: string, properties?: Record<string, unknown>) {
  if (!isPostHogEnabled()) return;
  initPostHogClient().capture(event, properties);
}
