import { type Metadata } from "next";
import { FaqSection, SiteFooter } from "~/components/site/Landing";
import { Nav } from "~/components/site/Nav";
import { PricingSection } from "~/components/site/PricingSection";
import { pricingPlans } from "~/config/pricing";
import { absoluteUrl, siteConfig } from "~/config/site";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "ListMySaaS plans for submitting your SaaS to 100+ directories and launch platforms.",
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  return (
    <main className="lms-page lms-home lms-pricing-page min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "SoftwareApplication",
                name: siteConfig.name,
                applicationCategory: "BusinessApplication",
                operatingSystem: "Web",
                url: absoluteUrl("/pricing"),
                offers: pricingPlans.flatMap((plan) => [
                  {
                    "@type": "Offer",
                    name: `${plan.name} monthly`,
                    price: plan.monthlyPrice,
                    priceCurrency: "USD",
                    url: absoluteUrl("/pricing"),
                  },
                  {
                    "@type": "Offer",
                    name: `${plan.name} yearly`,
                    price: plan.yearlyPrice,
                    priceCurrency: "USD",
                    url: absoluteUrl("/pricing"),
                  },
                ]),
              },
              ...pricingPlans.map((plan) => ({
                "@type": "Product",
                name: `${siteConfig.name} ${plan.name}`,
                description: plan.description,
                brand: { "@type": "Brand", name: siteConfig.name },
                offers: [
                  {
                    "@type": "Offer",
                    name: "Monthly",
                    price: plan.monthlyPrice,
                    priceCurrency: "USD",
                    url: absoluteUrl("/pricing"),
                    availability: "https://schema.org/InStock",
                    priceSpecification: {
                      "@type": "UnitPriceSpecification",
                      price: plan.monthlyPrice,
                      priceCurrency: "USD",
                      billingDuration: "P1M",
                    },
                  },
                  {
                    "@type": "Offer",
                    name: "Yearly",
                    price: plan.yearlyPrice,
                    priceCurrency: "USD",
                    url: absoluteUrl("/pricing"),
                    availability: "https://schema.org/InStock",
                    priceSpecification: {
                      "@type": "UnitPriceSpecification",
                      price: plan.yearlyPrice,
                      priceCurrency: "USD",
                      billingDuration: "P1Y",
                    },
                  },
                ],
              })),
            ],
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
