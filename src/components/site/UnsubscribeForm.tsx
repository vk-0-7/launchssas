"use client";

import Link from "next/link";
import { useState } from "react";

export function UnsubscribeForm({
  query,
  label,
}: {
  query: string;
  label: string;
}) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">(
    "idle",
  );
  async function unsubscribe() {
    setState("busy");
    const response = await fetch("/api/email/unsubscribe?" + query, {
      method: "POST",
    }).catch(() => null);
    setState(response?.ok ? "done" : "error");
  }
  if (state === "done")
    return (
      <p className="mt-4 text-[#5b6272]" role="status">
        Done. You won’t get {label} anymore. You can turn them back on from your{" "}
        <Link
          className="text-orange-600 underline"
          href="/dashboard/settings#email-settings"
        >
          dashboard
        </Link>
        .
      </p>
    );
  return (
    <>
      <p className="mt-4 text-[#5b6272]">Stop getting {label}?</p>
      <button
        type="button"
        onClick={unsubscribe}
        disabled={state === "busy"}
        className="mt-6 rounded-xl bg-orange-600 px-5 py-2.5 font-semibold text-white disabled:opacity-60"
      >
        {state === "busy" ? "Unsubscribing…" : "Unsubscribe"}
      </button>
      {state === "error" && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          Something went wrong. Please try again.
        </p>
      )}
    </>
  );
}
