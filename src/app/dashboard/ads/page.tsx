import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "~/lib/auth";
import { db } from "~/server/db";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { AdBillingButton } from "~/components/catalog/AdBillingButton";
import "~/styles/launch-form.css";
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
    <LaunchShell>
      <div className="lf ad-form">
        <div className="lf-title">
          <h1>Your ads</h1>
          <p>$4.99/week · Automatic weekly renewal</p>
          <Link className="ad-manage" href="/dashboard/ads/new">
            Create an ad
          </Link>
        </div>
        {!ads.length && (
          <section>
            <p>You haven’t submitted an ad yet.</p>
          </section>
        )}
        {ads.map((ad) => (
          <section key={ad.id} className="ad-order">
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
      </div>
    </LaunchShell>
  );
}
