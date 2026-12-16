"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { BillingInterval } from "~/config/pricing";
import { startGoogleSignIn } from "~/lib/google-sign-in";

export function CheckoutButton({
  plan,
  creditPack,
  label,
  billingInterval = "monthly",
  disabled = false,
}: {
  plan?: "starter" | "growth";
  creditPack?: "credits_10" | "credits_30" | "credits_75";
  label?: string;
  billingInterval?: BillingInterval;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState(false);

  async function beginCheckout() {
    setPending(true);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plan ? { plan, billingInterval } : { creditPack }),
      });
      if (response.status === 401) {
        await startGoogleSignIn("/pricing");
        return;
      }
      const payload = (await response.json()) as {
        url?: string;
        error?: { code?: string; message?: string };
      };
      if (!response.ok || !payload.url)
        throw new Error(
          payload.error?.message ?? "Checkout could not be started.",
        );
      window.location.assign(payload.url);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Checkout could not be started.",
      );
      setPending(false);
    }
  }

  const fallbackLabel = creditPack
    ? `Buy ${creditPack.split("_")[1]} credits`
    : `Start with ${plan === "starter" ? "Starter" : "Growth"}`;
  return (
    <button
      type="button"
      disabled={disabled || pending || (!plan && !creditPack)}
      onClick={() => void beginCheckout()}
    >
      {pending ? (
        <span className="lms-checkout-pending">
          <Loader2 className="h-4 w-4 animate-spin" />
          Opening checkout…
        </span>
      ) : (
        (label ?? fallbackLabel)
      )}
    </button>
  );
}
