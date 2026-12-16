"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import {
  pricingPlans,
  type BillingInterval,
  YEARLY_SAVINGS_PERCENT,
} from "~/config/pricing";
import { CheckoutButton } from "./CheckoutButton";
import { EarlyAccessOffer } from "./EarlyAccessOffer";

export function PricingSection() {
  const [billingInterval, setBillingInterval] =
    useState<BillingInterval>("monthly");
  const yearly = billingInterval === "yearly";

  return (
    <section id="pricing" className="lms-pricing-section">
      <div className="lms-pricing-heading">
        <h2>Pricing &amp; Plans</h2>
        <p>
          Placeholder pricing copy. Pick the plan that matches how many directories you want to reach.
        </p>
      </div>
      <div
        className="lms-pricing-toggle"
        role="group"
        aria-label="Billing interval"
      >
        <button
          type="button"
          className={!yearly ? "is-active" : ""}
          aria-pressed={!yearly}
          onClick={() => setBillingInterval("monthly")}
        >
          Monthly
        </button>
        <button
          type="button"
          className={yearly ? "is-active" : ""}
          aria-pressed={yearly}
          onClick={() => setBillingInterval("yearly")}
        >
          Yearly <span>−{YEARLY_SAVINGS_PERCENT}%</span>
        </button>
      </div>
      <div className="lms-pricing-grid">
        {pricingPlans.map((plan) => (
          <article
            key={plan.name}
            className={`lms-pricing-card ${
              plan.popular ? "lms-pricing-card-popular" : ""
            }`}
          >
            <div className="lms-pricing-name-row">
              <h3>{plan.name}</h3>
              {plan.popular && <span>Most popular</span>}
            </div>
            <p className="lms-pricing-description">{plan.description}</p>
            <div className="lms-pricing-price">
              <strong>
                ${yearly ? plan.yearlyMonthlyPrice : plan.monthlyPrice}
              </strong>
              <span>/month</span>
            </div>
            <p
              className={`lms-pricing-billed ${yearly ? "" : "is-hidden"}`}
              aria-hidden={!yearly}
            >
              or ${plan.yearlyPrice}/year, billed yearly
            </p>
            {!yearly && <EarlyAccessOffer />}
            <CheckoutButton
              plan={plan.slug}
              billingInterval={billingInterval}
            />
            <ul>
              {plan.features.map((feature) => (
                <li key={feature}>
                  <Check className="h-4 w-4" /> <span>{feature}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
