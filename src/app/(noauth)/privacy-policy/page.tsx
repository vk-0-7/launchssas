import type { Metadata } from "next";
import { LegalPage } from "~/components/site/LegalPage";
import { siteConfig } from "~/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${siteConfig.name} collects, uses, shares, and protects information.`,
  alternates: { canonical: "/privacy-policy" },
};

// TODO: placeholder template. Have this reviewed before launch.
export default function PrivacyPolicy() {
  return (
    <LegalPage
      title="Privacy Policy"
      summary={`This policy explains what ${siteConfig.name} processes when you submit a product, create an account, or use our website.`}
    >
      <h2>1. Information we collect</h2>
      <p>
        Account details from sign-in (such as your name, email address, and profile image), the product information you submit for listing (such as your URL, description, logo, and screenshots), and usage data such as page views, referrers, and device information.
      </p>
      <h2>2. How we use information</h2>
      <p>
        To provide the service, prepare and submit your listings, show listing status, process payments, provide support, keep the service secure, and improve the product.
      </p>
      <h2>3. Sharing</h2>
      <p>
        Product information you submit is shared with the directories and platforms you choose to be listed on. We also rely on service providers for hosting, authentication, analytics, and payments. We do not sell personal information.
      </p>
      <h2>4. Retention</h2>
      <p>
        We keep information for as long as your account is active or as needed to provide the service and meet legal obligations. Listings already published on third-party sites are controlled by those sites.
      </p>
      <h2>5. Your choices</h2>
      <p>
        You can edit your profile and delete your account at any time from your dashboard settings. Deleting your account removes your profile, launches, comments, reviews, and votes from our site. Payment records are kept by our payment provider. You may also ask to access, correct, or delete your personal information using the address below.
      </p>
      <h2>6. Contact</h2>
      <p>
        For privacy questions or data requests, contact us at{" "}
        {siteConfig.email ? <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a> : "our support email"}.
      </p>
    </LegalPage>
  );
}
