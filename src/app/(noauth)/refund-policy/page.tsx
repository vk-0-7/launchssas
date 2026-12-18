import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "~/components/site/LegalPage";
import { BUNDLE_DIRECTORY_PLAN, LAUNCH_PLANS, usd } from "~/config/pricing";
import { DIRECTORY_PLANS } from "~/config/directory-service";
import { siteConfig } from "~/config/site";
import { AD_PRICE_CENTS } from "~/lib/ads";
import { BUNDLE_LAUNCH_CENTS, REFUND_WINDOW_DAYS } from "~/config/refunds";

export const metadata: Metadata = {
  title: "Refund Policy",
  description: `When ${siteConfig.name} refunds launches, directory submissions and sidebar ads.`,
  alternates: { canonical: "/refund-policy" },
};

const packages = Object.values(DIRECTORY_PLANS)
  .map((plan) => `${plan.name} (${usd(plan.price * 100)})`)
  .join(" and ");

export default function RefundPolicy() {
  const contact = siteConfig.email ? (
    <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>
  ) : (
    "our support email"
  );
  return (
    <LegalPage
      title="Refund Policy"
      summary="Simple rules: you get your money back for anything we haven’t started or couldn’t deliver."
    >
      <h2>Premium launch ({usd(LAUNCH_PLANS.Premium.cents)})</h2>
      <ul>
        <li>Full refund any time before your launch goes live.</li>
        <li>
          No refund once it is live: the spot, the badge and the link have been
          delivered.
        </li>
        <li>
          If we can’t publish your launch (for example someone else’s launch of
          the same website was paid first), we refund it in full without you
          asking.
        </li>
      </ul>
      <h2>Directory submissions</h2>
      <p>For the {packages} packages:</p>
      <ul>
        <li>Full refund before we start submitting.</li>
        <li>
          No refund once submissions have started, because the work can’t be
          undone.
        </li>
        <li>
          If we submit you to fewer directories than your package promised, we
          refund the difference pro rata when the order finishes. For example,
          90 of 100 directories means 10% back.
        </li>
        <li>
          Each directory decides on its own whether to publish a listing, so a
          directory that rejects or ignores a submission isn’t refunded.
        </li>
      </ul>
      <h2>
        {LAUNCH_PLANS.Bundle.name} ({usd(LAUNCH_PLANS.Bundle.cents)})
      </h2>
      <p>
        The bundle is two purchases in one. The launch part (
        {usd(BUNDLE_LAUNCH_CENTS)}) follows the Premium launch rules, and the
        directory part ({usd(LAUNCH_PLANS.Bundle.cents - BUNDLE_LAUNCH_CENTS)},{" "}
        {DIRECTORY_PLANS[BUNDLE_DIRECTORY_PLAN].directoryCount} directories)
        follows the directory rules.
      </p>
      <h2>Sidebar ads ({usd(AD_PRICE_CENTS)}/week)</h2>
      <ul>
        <li>
          Cancel any time. Your ad runs to the end of the week you paid for.
        </li>
        <li>We don’t refund part of a week.</li>
        <li>
          If we can’t run your ad (for example it breaks our{" "}
          <Link href="/terms-and-conditions">terms</Link>), we refund the week
          in full.
        </li>
      </ul>
      <h2>Free launches and relaunches</h2>
      <p>
        Free launches cost nothing, so there is nothing to refund. A paid
        relaunch follows the Premium launch rules.
      </p>
      <h2>How to ask</h2>
      <p>
        Email {contact} from the address on your account within{" "}
        {REFUND_WINDOW_DAYS} days of paying, with the product name. Refunds go
        back to the original payment method through our payment provider, Dodo
        Payments, and usually arrive within 5–10 business days. Refunds we owe
        you because of a duplicate or a shortfall are sent without you asking.
      </p>
      <p>
        Nothing here limits any right you have under the consumer law where you
        live.
      </p>
    </LegalPage>
  );
}
