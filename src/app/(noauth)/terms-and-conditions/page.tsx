import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "~/components/site/LegalPage";
import { siteConfig } from "~/config/site";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `The terms that govern your use of ${siteConfig.name}.`,
  alternates: { canonical: "/terms-and-conditions" },
};

// TODO: placeholder template. Have this reviewed before launch.
export default function TermsAndConditions() {
  return (
    <LegalPage
      title="Terms of Service"
      summary={`These terms govern your use of ${siteConfig.name}'s directory submission and listing-tracking services.`}
    >
      <h2>1. Agreement</h2>
      <p>
        These Terms are an agreement between you and {siteConfig.name} (&quot;we,&quot; &quot;us,&quot; or &quot;our&quot;). By creating an account or using the service, you agree to them.
      </p>
      <h2>2. What we provide</h2>
      <p>
        We prepare listing content for your product and submit it to third-party directories and platforms. Each third party decides whether and when to publish a listing; we do not guarantee approval, placement, traffic, or backlinks.
      </p>
      <h2>3. Your content</h2>
      <p>
        You keep your rights in the product information you provide and grant us permission to use, adapt, and submit it for the purpose of providing the service. You confirm you have the right to share it.
      </p>
      <h2>4. Acceptable use</h2>
      <p>
        You may not use the service to submit unlawful, misleading, or infringing content, or products you are not authorized to represent.
      </p>
      <h2>5. Payments</h2>
      <p>
        Paid plans are billed as described on the pricing page. Refunds follow our <Link href="/refund-policy">refund policy</Link>.
      </p>
      <h2>6. Disclaimers and liability</h2>
      <p>
        The service is provided &quot;as is.&quot; To the fullest extent permitted by law, we are not liable for indirect or consequential damages, or for the actions of third-party directories.
      </p>
      <h2>7. Changes and contact</h2>
      <p>
        We may update these Terms and will post changes here. Questions:{" "}
        {siteConfig.email ? <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a> : "contact our support email"}.
      </p>
    </LegalPage>
  );
}
