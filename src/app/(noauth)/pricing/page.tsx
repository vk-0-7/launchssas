import { type Metadata } from "next";
import { FaqSection, SiteFooter } from "~/components/site/Landing";
import { Nav } from "~/components/site/Nav";
import { PricingSection } from "~/components/site/PricingSection";
import {
  DIRECTORY_PLANS,
  DIRECTORY_PLAN_IDS,
} from "~/config/directory-service";
import { LAUNCH_PLANS, LAUNCH_PLAN_IDS } from "~/config/pricing";
import { absoluteUrl, siteConfig } from "~/config/site";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Launch your SaaS free or go Premium for $4.99. Directory submissions from $49 and sidebar ads for $4.99 a week.",
  alternates: { canonical: "/pricing" },
};

const offers = [
  ...LAUNCH_PLAN_IDS.map((id) => ({
    name: `${LAUNCH_PLANS[id].name} launch`,
    price: LAUNCH_PLANS[id].cents / 100,
  })),
  ...DIRECTORY_PLAN_IDS.map((id) => ({
    name: `Submission to ${DIRECTORY_PLANS[id].directoryCount} directories`,
    price: DIRECTORY_PLANS[id].price,
  })),
];

export default function PricingPage() {
  return (
    <main className="lms-page lms-home lms-pricing-page min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: siteConfig.name,
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web",
            url: absoluteUrl("/pricing"),
            offers: offers.map((offer) => ({
              "@type": "Offer",
              ...offer,
              priceCurrency: "USD",
              url: absoluteUrl("/pricing"),
            })),
          }),
        }}
      />
      <Nav />
      <PricingSection />
      <FaqSection />
      <SiteFooter />
    </main>
  );
}
