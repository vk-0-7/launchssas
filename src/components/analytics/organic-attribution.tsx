"use client";

import { useEffect } from "react";
import { capturePostHogEvent, initPostHogClient } from "~/lib/posthog-client";
import { classifyAcquisitionSource } from "~/lib/attribution";

const KEY = "lms_first_touch";

function readCookie(name: string) {
  const value = document.cookie.split("; ").find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1);
  if (!value) return null;
  try { return JSON.parse(decodeURIComponent(value)); } catch { return null; }
}

export function OrganicAttribution() {
  useEffect(() => {
    const existing = window.localStorage.getItem(KEY);
    if (existing) return;
    const captured = readCookie(KEY);
    if (captured) {
      window.localStorage.setItem(KEY, JSON.stringify(captured));
      initPostHogClient().register_once({ first_touch_landing_page: captured.landing_page, first_touch_cluster: captured.landing_cluster, first_touch_source: captured.source });
      capturePostHogEvent("first_touch_captured", captured);
      return;
    }
    const source = new URLSearchParams(window.location.search).get("utm_source");
    const referrer = document.referrer;
    const touch = { landing_page: window.location.pathname, landing_cluster: window.location.pathname.split("/").find(Boolean) ?? "home", referrer, source: classifyAcquisitionSource(source, referrer), captured_at: new Date().toISOString() };
    window.localStorage.setItem(KEY, JSON.stringify(touch));
    initPostHogClient().register_once({ first_touch_landing_page: touch.landing_page, first_touch_cluster: touch.landing_cluster, first_touch_source: touch.source });
    capturePostHogEvent("first_touch_captured", touch);
  }, []);
  return null;
}
