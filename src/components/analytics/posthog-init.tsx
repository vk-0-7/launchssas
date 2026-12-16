"use client";

import { useEffect } from "react";
import { initPostHogClient } from "~/lib/posthog-client";

export function PostHogInit() {
  useEffect(() => {
    initPostHogClient();
  }, []);

  return null;
}
