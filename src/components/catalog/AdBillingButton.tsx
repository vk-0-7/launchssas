"use client";
import { useState } from "react";
export function AdBillingButton({ id }: { id: string }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div>
      <button
        className="ad-manage"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const r = await fetch("/api/ads/portal", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id }),
            });
            const data = (await r.json()) as { url?: string; error?: string };
            if (!r.ok || !data.url)
              throw new Error(data.error ?? "Could not open billing.");
            window.location.assign(data.url);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Please try again.");
            setBusy(false);
          }
        }}
      >
        {busy ? "Opening…" : "Manage / cancel subscription"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
