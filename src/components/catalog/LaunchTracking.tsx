"use client";

import { useEffect } from "react";

function send(productId: string, event: "view" | "click") {
  beacon(`/api/products/${productId}/track?event=${event}`);
}

/** Posts without holding up navigation. */
export function beacon(url: string) {
  if (!navigator.sendBeacon?.(url))
    void fetch(url, { method: "POST", keepalive: true }).catch(() => undefined);
}

/** Once per browser, per key, per day (UTC). */
export function firstToday(key: string) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(key) === today) return false;
    localStorage.setItem(key, today);
  } catch {
    // Private mode: count it.
  }
  return true;
}

/** Once per browser tab session, per key. */
export function firstThisSession(key: string) {
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
  } catch {
    // Count it.
  }
  return true;
}

/** Counts a view of this product page. Not rendered for the maker. */
export function ViewTracker({ productId }: { productId: string }) {
  useEffect(() => {
    if (firstToday(`lms-view:${productId}`)) send(productId, "view");
  }, [productId]);
  return null;
}

/** The product's website link; counts the click without a redirect. */
export function VisitLink({
  productId,
  count,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  productId: string;
  count: boolean;
}) {
  return (
    <a
      {...props}
      onClick={() => {
        if (!count) return;
        if (firstThisSession(`lms-click:${productId}`))
          send(productId, "click");
      }}
    />
  );
}
