import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "~/lib/auth";
import { db } from "~/server/db";
import { AccountShell } from "~/components/catalog/AccountShell";
import { AdBillingButton } from "~/components/catalog/AdBillingButton";
import { StatChart } from "~/components/catalog/StatChart";
import { adStats, type AdStats } from "~/server/ads";
import "~/styles/ads.css";
export const metadata = {
  title: "Your ads",
  robots: { index: false, follow: false },
};
const number = (value: number) => value.toLocaleString("en-US");
const rate = (clicks: number, views: number) => {
  const value = views ? (clicks / views) * 100 : 0;
  return `${value.toFixed(value && value < 10 ? 1 : 0)}%`;
};

function AdNumbers({ stats }: { stats: AdStats }) {
  const tiles = [
    [
      "Views",
      number(stats.views),
      `${number(stats.week.views)} in the last 7 days`,
    ],
    [
      "Clicks",
      number(stats.clicks),
      `${number(stats.week.clicks)} in the last 7 days`,
    ],
    [
      "Click-through",
      rate(stats.clicks, stats.views),
      "of views clicked your ad",
    ],
    stats.paidWeek
      ? [
          "This paid week",
          `${number(stats.paidWeek.views)} / ${number(stats.paidWeek.clicks)}`,
          "views / clicks",
        ]
      : ["This paid week", "—", "Your ad isn’t running now"],
  ];
  return (
    <div className="ad-stats">
      <dl className="stat-tiles">
        {tiles.map(([label, value, note]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            <small>{note}</small>
          </div>
        ))}
      </dl>
      <StatChart days={stats.days} />
    </div>
  );
}

export default async function Ads({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const { saved } = await searchParams;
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
  const stats = await adStats(
    ads.filter((ad) => ad.status !== "checkout_failed"),
  );
  return (
    <AccountShell
      title="Your ads"
      intro="$4.99/week · Renews weekly until you cancel. A view counts when your ad is on screen, once per visitor a day; your own visits don’t count."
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
          {saved === ad.id && (
            <p role="status" className="ad-saved">
              Saved. Your ad shows the changes now.
            </p>
          )}
          <div className="ad-order-head">
            <h2>{ad.name}</h2>
            {ad.status !== "checkout_failed" && (
              <Link className="ad-manage" href={`/dashboard/ads/${ad.id}/edit`}>
                Edit ad
              </Link>
            )}
          </div>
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
          {stats.get(ad.id) && <AdNumbers stats={stats.get(ad.id)!} />}
          {ad.subscriptionId && <AdBillingButton id={ad.id} />}
        </section>
      ))}
    </AccountShell>
  );
}
