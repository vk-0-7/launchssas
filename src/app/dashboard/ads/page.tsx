import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "~/lib/auth";
import { db } from "~/server/db";
import { AccountShell } from "~/components/catalog/AccountShell";
import { AdBillingButton } from "~/components/catalog/AdBillingButton";
import "~/styles/ads.css";
export const metadata = {
  title: "Your ads",
  robots: { index: false, follow: false },
};
export default async function Ads() {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user) redirect("/sign-in?returnTo=%2Fdashboard%2Fads");
  const ads = await db.adBooking.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slot: true,
      status: true,
      checkoutId: true,
      subscriptionId: true,
      paidUntil: true,
    },
  });
  return (
    <AccountShell
      title="Your ads"
      intro="$4.99/week · Renews weekly until you cancel"
      actions={
        <Link className="acct-primary" href="/dashboard/ads/new">
          Create an ad
        </Link>
      }
    >
      {!ads.length && (
        <section className="acct-card">
          <p>You haven’t submitted an ad yet.</p>
        </section>
      )}
      {ads.map((ad) => (
        <section key={ad.id} className="acct-card ad-order">
          <h2>{ad.name}</h2>
          <p>
            {ad.slot === "left" ? "Left sidebar" : "Right sidebar"} ·{" "}
            {ad.status === "pending"
              ? "Awaiting payment confirmation"
              : ad.status.replaceAll("_", " ")}
          </p>
          {ad.paidUntil && (
            <p>
              Paid through{" "}
              {ad.paidUntil.toLocaleDateString("en-US", { timeZone: "UTC" })}{" "}
              (UTC)
            </p>
          )}
          {ad.subscriptionId && <AdBillingButton id={ad.id} />}
        </section>
      ))}
    </AccountShell>
  );
}
