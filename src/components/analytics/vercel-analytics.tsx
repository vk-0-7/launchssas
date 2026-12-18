"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { scrubAnalyticsUrl } from "~/lib/analytics";

function beforeSend(event: BeforeSendEvent) {
  const url = scrubAnalyticsUrl(event.url);
  return url ? { ...event, url } : null;
}

export function VercelAnalytics() {
  return (
    <>
      <Analytics beforeSend={beforeSend} />
      <SpeedInsights
        beforeSend={(event) => {
          const url = scrubAnalyticsUrl(event.url);
          return url ? { ...event, url } : null;
        }}
      />
    </>
  );
}
