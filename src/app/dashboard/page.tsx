import Image from "next/image";
import Link from "next/link";
import { launchPlanName } from "~/config/pricing";
import { weekLabel } from "~/lib/launch-week";
import { db } from "~/server/db";
import { type Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountShell } from "~/components/catalog/AccountShell";
import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { statTotals } from "~/server/stats";
import { listOrders } from "~/server/directory/orders";
import { myInvites } from "~/server/co-makers";
import { displayName } from "~/lib/display-name";
import { CoMakerInvites } from "~/components/site/CoMakerInvites";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

const upcomingDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in?returnTo=%2Fdashboard");

  const launches = await db.productLaunch.findMany({
    where: {
      userId: session.user.id,
      OR: [{ published: true }, { checkoutId: { not: null } }],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      logo: true,
      plan: true,
      published: true,
      issue: true,
      scheduledWeek: true,
    },
  });
  const [totals, orders, invites] = await Promise.all([
    statTotals(
      launches.filter((item) => item.published).map((item) => item.id),
    ),
    listOrders(session.user.id),
    myInvites(session.user),
  ]);
  const firstName = session.user.name?.trim().split(" ")[0];

  return (
    <AccountShell
      title={firstName ? `Welcome, ${firstName}` : "Welcome"}
      actions={
        <>
          {isAdmin(session.user) && (
            <Link className="acct-button" href="/admin">
              Admin
            </Link>
          )}
          <Link className="acct-primary" href="/dashboard/product/new">
            New launch
          </Link>
        </>
      }
    >
      <section className="acct-card" aria-labelledby="products-title">
        <h2 id="products-title">Your products</h2>
        {launches.length === 0 && (
          <p>No products yet. Launch one for free to get started.</p>
        )}
        <ul className="acct-list">
          {launches.map((item) => {
            const scheduled =
              item.scheduledWeek && item.scheduledWeek.getTime() > Date.now()
                ? item.scheduledWeek
                : null;
            const stats = totals.get(item.id);
            return (
              <li key={item.id}>
                <Image
                  src={item.logo}
                  alt=""
                  width={44}
                  height={44}
                  unoptimized
                />
                <div>
                  <strong>
                    <Link href={`/products/${item.id}`}>{item.name}</Link>
                    <span>{launchPlanName(item.plan)}</span>
                  </strong>
                  <small>
                    {item.published
                      ? scheduled
                        ? `Launches ${weekLabel(scheduled.getTime())}, ${upcomingDate.format(scheduled)}`
                        : `Live · ${(stats?.views ?? 0).toLocaleString("en-US")} views · ${(stats?.clicks ?? 0).toLocaleString("en-US")} clicks`
                      : item.issue === "refunded"
                        ? "Not listed · Payment refunded"
                        : item.issue === "removed_by_admin"
                          ? "Taken down · Open it for details"
                          : item.issue === "duplicate_after_payment" ||
                              item.issue === "refunding"
                            ? "This website was listed before your payment cleared. We’ll refund you."
                            : "Awaiting payment confirmation"}
                  </small>
                </div>
                {item.issue !== "refunded" && (
                  <Link
                    className="acct-button"
                    href={`/dashboard/product/${item.id}/edit`}
                    aria-label={`Edit ${item.name}`}
                  >
                    Edit
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <CoMakerInvites
        initial={invites.map((invite) => ({
          id: invite.id,
          accepted: !!invite.acceptedAt,
          productId: invite.product.id,
          productName: invite.product.name,
          ownerName: displayName(invite.ownerName, "A maker"),
        }))}
      />
      <section className="acct-card" aria-labelledby="directory-orders">
        <h2 id="directory-orders">
          Directory submissions
          <Link href="/directories">Submit a product</Link>
        </h2>
        {orders.length === 0 && (
          <p>We can submit your product to up to 300 directories for you.</p>
        )}
        <ul className="acct-list">
          {orders.map((order) => (
            <li key={order.id}>
              <Image
                src={order.logo}
                alt=""
                width={44}
                height={44}
                unoptimized
              />
              <div>
                <strong>
                  <Link href={`/dashboard/directories/${order.id}`}>
                    {order.name}
                  </Link>
                </strong>
                <small>
                  {order.issue
                    ? "Refund due"
                    : order.status === "pending_payment"
                      ? "Awaiting payment"
                      : `${order.summary.live} live · ${order.summary.review} in review · ${order.summary.progress} to go`}
                </small>
              </div>
              <Link
                className="acct-button"
                href={`/dashboard/directories/${order.id}`}
                aria-label={`Results for ${order.name}`}
              >
                Results
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </AccountShell>
  );
}
