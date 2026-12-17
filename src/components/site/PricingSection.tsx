import Link from "next/link";
import { Check } from "lucide-react";
import {
  DIRECTORY_PLANS,
  DIRECTORY_PLAN_IDS,
} from "~/config/directory-service";
import { LAUNCH_PLANS, LAUNCH_PLAN_IDS, usd } from "~/config/pricing";
import { AD_PRICE_CENTS } from "~/lib/ads";

type Offer = {
  name: string;
  price: string;
  per: string;
  description: string;
  features: readonly string[];
  href: string;
  action: string;
  popular?: boolean;
};

const groups: { title: string; offers: Offer[] }[] = [
  {
    title: "Launch your product",
    offers: LAUNCH_PLAN_IDS.map((id) => {
      const plan = LAUNCH_PLANS[id];
      return {
        name: plan.name,
        price: usd(plan.cents),
        per: plan.cents ? "one-time" : "",
        description: plan.description,
        features: plan.features,
        href: "/dashboard/product/new?plan=" + id.toLowerCase(),
        action: plan.cents ? "Launch for " + usd(plan.cents) : "Launch free",
        popular: id === "Premium",
      };
    }),
  },
  {
    title: "Other ways to get seen",
    offers: [
      ...DIRECTORY_PLAN_IDS.map((id) => {
        const plan = DIRECTORY_PLANS[id];
        return {
          name: plan.name,
          price: "$" + plan.price,
          per: "one-time",
          description: "Directory submissions only, without a launch here.",
          features: [
            `We submit you to ${plan.directoryCount} directories`,
            "Live status of every listing",
          ],
          href: "/directories?submit=1&plan=" + id,
          action: `Submit to ${plan.directoryCount} directories`,
        };
      }),
      {
        name: "Sidebar ad",
        price: usd(AD_PRICE_CENTS),
        per: "/week",
        description: "Your product in the left or right sidebar.",
        features: ["Links to your website", "Renews weekly, cancel anytime"],
        href: "/dashboard/ads/new?slot=left",
        action: "Place an ad",
      },
    ],
  },
];

export function PricingSection() {
  return (
    <section id="pricing" className="lms-pricing-section">
      <div className="lms-pricing-heading">
        <h2>Pricing</h2>
        <p>Launch free. Pay only if you want more reach.</p>
      </div>
      {groups.map((group) => (
        <div key={group.title} className="lms-pricing-group">
          <h3>{group.title}</h3>
          <div className="lms-pricing-grid">
            {group.offers.map((offer) => (
              <article
                key={offer.name}
                className={`lms-pricing-card ${
                  offer.popular ? "lms-pricing-card-popular" : ""
                }`}
              >
                <div className="lms-pricing-name-row">
                  <h3>{offer.name}</h3>
                </div>
                <p className="lms-pricing-description">{offer.description}</p>
                <div className="lms-pricing-price">
                  <strong>{offer.price}</strong>
                  <span>{offer.per}</span>
                </div>
                <ul>
                  {offer.features.map((feature) => (
                    <li key={feature}>
                      <Check className="h-4 w-4" /> <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Link href={offer.href}>{offer.action}</Link>
              </article>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
