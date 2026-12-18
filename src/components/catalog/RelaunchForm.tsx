"use client";
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LAUNCH_PLANS, usd } from "~/config/pricing";
import { LaunchShell } from "./LaunchShell";
import { LaunchWeekPicker } from "./LaunchWeekPicker";
import "~/styles/launch-form.css";
import { trackEvent } from "~/lib/analytics";

const PLANS = ["Free", "Premium"] as const;
type Plan = (typeof PLANS)[number];

export function RelaunchForm({
  launch,
}: {
  launch: { id: string; name: string; lastLaunch: string };
}) {
  const [whatsNew, setWhatsNew] = useState("");
  const [plan, setPlan] = useState<Plan>("Premium");
  const [week, setWeek] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const total = LAUNCH_PLANS[plan].cents;
  const ready = whatsNew.trim().length >= 20;

  async function submit() {
    if (!ready) {
      setError("Tell people what’s new in at least 20 characters.");
      return;
    }
    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/products/${launch.id}/relaunch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ whatsNew, plan, week }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url)
        throw new Error(data.error ?? "Couldn’t relaunch. Try again.");
      trackEvent("Relaunch submitted", { plan });
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t relaunch.");
      setSending(false);
    }
  }

  const pay = total ? `Pay ${usd(total)} and relaunch` : "Relaunch free";
  return (
    <LaunchShell className="lf-page">
      <form
        className="lf"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="lf-title">
          <h1>Relaunch {launch.name}</h1>
          <p>
            Your last launch went live on {launch.lastLaunch}. A relaunch gets
            its own page and week, starting from zero upvotes; the old page
            stays up and links to the new one. Edit the listing’s details after
            relaunching.
          </p>
        </div>
        <section className="lf-fields">
          <label>
            What’s new <i>*</i>
            <textarea
              required
              minLength={20}
              maxLength={600}
              rows={5}
              placeholder="The biggest changes since your last launch: new features, a redesign, new platforms…"
              value={whatsNew}
              onChange={(e) => setWhatsNew(e.target.value)}
            />
            <small>{whatsNew.length}/600</small>
          </label>
        </section>
        <div className="lf-heading orange">
          <h2>Choose your relaunch</h2>
          <p>Relaunch free, or pay once for more visibility.</p>
        </div>
        <div className="lf-plans">
          {PLANS.map((id) => {
            const option = LAUNCH_PLANS[id];
            return (
              <button
                type="button"
                key={id}
                aria-pressed={plan === id}
                onClick={() => setPlan(id)}
              >
                <strong>
                  {option.name}
                  {plan === id && <b>Selected</b>}
                </strong>
                <p>{option.description}</p>
                <span className="lf-price">
                  {usd(option.cents)}
                  {option.cents > 0 && <small> one-time</small>}
                </span>
                <span className="lf-benefits">
                  {option.features.map((feature) => (
                    <span key={feature}>
                      <Check />
                      {feature}
                    </span>
                  ))}
                </span>
                <span className="lf-pick">
                  {plan === id ? "Selected" : "Choose"} <ArrowRight />
                </span>
              </button>
            );
          })}
        </div>
        <div className="lf-heading gray">
          <h2>When to relaunch</h2>
        </div>
        <LaunchWeekPicker
          free={plan === "Free"}
          value={week}
          change={setWeek}
        />
        <div className="lf-sticky">
          {error && <p role="alert">{error}</p>}
          <div>
            <strong>
              {LAUNCH_PLANS[plan].name} relaunch
              {total > 0 && " · " + usd(total)}
            </strong>
            <small>
              {total > 0 ? (
                <>
                  Secure checkout by Dodo Payments ·{" "}
                  <Link href="/refund-policy">Refund policy</Link>
                </>
              ) : (
                <Link href={`/products/${launch.id}`}>Cancel</Link>
              )}
            </small>
          </div>
          <button disabled={sending}>
            {sending ? "Submitting…" : pay}
            <ArrowRight />
          </button>
        </div>
      </form>
    </LaunchShell>
  );
}
