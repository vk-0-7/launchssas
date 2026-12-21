"use client";
import { useState } from "react";
import { RiAddLine, RiGiftLine, RiLoader4Line } from "react-icons/ri";
import {
  DIRECTORY_PLANS,
  DIRECTORY_PLAN_IDS,
  type DirectoryPlan,
} from "~/config/directory-service";
import { trackEvent } from "~/lib/analytics";

const PITCH: Record<DirectoryPlan, string> = {
  starter:
    "100 more directories on top of your free ones, including sites that need a sign-up. We confirm the emails for you.",
  growth:
    "250 more directories on top of your free ones: our full list of startup, SaaS and AI directories, sign-ups included.",
};

/**
 * Shown on a free order's dashboard: either paid plan joins this order, so
 * nothing has to be set up again.
 */
export function UpgradeOffer({ orderId }: { orderId: string }) {
  const [busy, setBusy] = useState<DirectoryPlan | null>(null);
  const [error, setError] = useState("");

  async function add(plan: DirectoryPlan) {
    setBusy(plan);
    setError("");
    try {
      const response = await fetch(`/api/directories/${orderId}/upgrade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!response.ok || !result.url)
        throw new Error(result.error ?? "Checkout could not be started.");
      trackEvent("Directory checkout started", { plan, upgrade: true });
      window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      setBusy(null);
    }
  }

  return (
    <section className="od-card od-upgrade" aria-labelledby="od-upgrade-title">
      <h2 id="od-upgrade-title">
        <RiGiftLine aria-hidden="true" /> Get more out of this launch
      </h2>
      <p className="od-muted">
        Your 20 free directories are on us. Add a plan and it joins this order,
        with nothing to set up again.
      </p>
      <div className="od-upgrade-plans">
        {DIRECTORY_PLAN_IDS.map((id) => {
          const plan = DIRECTORY_PLANS[id];
          return (
            <div key={id} className="od-upgrade-plan">
              <h3>
                +{plan.directoryCount} directories
                {id === "growth" && <span>Best value</span>}
              </h3>
              <p>{PITCH[id]}</p>
              <p className="od-upgrade-price">
                <strong>${plan.price}</strong> one-time
              </p>
              <button
                type="button"
                className={id === "growth" ? "od-primary" : "od-button"}
                disabled={busy !== null}
                onClick={() => void add(id)}
              >
                {busy === id ? (
                  <RiLoader4Line className="od-spin" aria-hidden="true" />
                ) : (
                  <RiAddLine aria-hidden="true" />
                )}
                Add for ${plan.price}
              </button>
            </div>
          );
        })}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
