import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountShell } from "~/components/catalog/AccountShell";
import { StatChart } from "~/components/catalog/StatChart";
import { auth } from "~/lib/auth";
import { ANALYTICS_RANGES, makerAnalytics } from "~/server/stats";

export const metadata = {
  title: "Analytics",
  robots: { index: false, follow: false },
};

const number = (value: number) => value.toLocaleString("en-US");
const rate = (clicks: number, views: number) => {
  const value = views ? (clicks / views) * 100 : 0;
  return `${value.toFixed(value && value < 10 ? 1 : 0)}%`;
};

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user) redirect("/sign-in?returnTo=%2Fdashboard%2Fanalytics");
  const asked = Number((await searchParams).days);
  const range = ANALYTICS_RANGES.find((days) => days === asked) ?? 30;
  const stats = await makerAnalytics(user.id, range);
  return (
    <AccountShell
      title="Analytics"
      intro="Each visitor counts once a day. Your own visits don’t count."
      actions={
        stats.products.length > 0 && (
          <nav className="acct-range" aria-label="Period">
            {ANALYTICS_RANGES.map((days) => (
              <Link
                key={days}
                href={`/dashboard/analytics?days=${days}`}
                aria-current={days === range ? "true" : undefined}
              >
                {days} days
              </Link>
            ))}
          </nav>
        )
      }
    >
      {!stats.products.length ? (
        <section className="acct-card acct-empty">
          <h2>No numbers yet</h2>
          <p>Views, clicks and upvotes show up here once you launch.</p>
          <Link className="acct-primary" href="/dashboard/product/new">
            Launch your product
          </Link>
        </section>
      ) : (
        <>
          <section className="acct-card" aria-label="All products">
            <dl className="stat-tiles">
              {(
                [
                  ["Page views", number(stats.views)],
                  ["Website clicks", number(stats.clicks)],
                  ["Click-through", rate(stats.clicks, stats.views)],
                  ["Upvotes", number(stats.upvotes)],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <StatChart days={stats.days} />
            <details className="acct-days">
              <summary>Show daily numbers</summary>
              <div>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      <th scope="col">Views</th>
                      <th scope="col">Clicks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...stats.days].reverse().map((day) => (
                      <tr key={day.day}>
                        <th scope="row">{day.day}</th>
                        <td>{number(day.views)}</td>
                        <td>{number(day.clicks)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
          <section className="acct-card" aria-labelledby="by-product">
            <h2 id="by-product">By product</h2>
            <div className="acct-table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Views</th>
                    <th scope="col">Clicks</th>
                    <th scope="col">Click-through</th>
                    <th scope="col">Upvotes</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.products.map((product) => (
                    <tr key={product.id}>
                      <th scope="row">
                        <Link href={`/products/${product.id}#stats`}>
                          <Image
                            src={product.logo}
                            alt=""
                            width={28}
                            height={28}
                            unoptimized
                          />
                          {product.name}
                        </Link>
                      </th>
                      <td>{number(product.views)}</td>
                      <td>{number(product.clicks)}</td>
                      <td>{rate(product.clicks, product.views)}</td>
                      <td>{number(product.upvotes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </AccountShell>
  );
}
