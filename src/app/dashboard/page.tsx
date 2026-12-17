import Link from "next/link";
import { weekLabel } from "~/lib/launch-week";
import { db } from "~/server/db";
import { type Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Nav } from "~/components/site/Nav";
import { EmailSettings } from "~/components/site/EmailSettings";
import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { getEmailPreferences } from "~/server/email-notifications";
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
      plan: true,
      published: true,
      issue: true,
      scheduledWeek: true,
    },
  });
  const [emailPreferences, totals, orders, invites] = await Promise.all([
    getEmailPreferences(session.user.id),
    statTotals(
      launches.filter((item) => item.published).map((item) => item.id),
    ),
    listOrders(session.user.id),
    myInvites(session.user),
  ]);
  const firstName = session.user.name?.split(" ")[0];

  return (
    <main className="lms-page min-h-screen">
      <Nav />
      <section className="mx-auto w-full max-w-5xl px-5 py-12 sm:px-8">
        <h1 className="lms-display-bold text-3xl font-extrabold tracking-tight text-[#232323] md:text-4xl">
          {firstName ? `Welcome, ${firstName}` : "Welcome"}
        </h1>
        <Link
          className="my-6 inline-block rounded-xl bg-orange-600 px-4 py-2 text-white"
          href="/dashboard/product/new"
        >
          New Launch
        </Link>
        {isAdmin(session.user) && (
          <Link
            className="my-6 ml-3 inline-block rounded-xl border border-[#d9dbe2] bg-white px-4 py-2 text-[#232323]"
            href="/admin"
          >
            Admin
          </Link>
        )}
        {launches.length === 0 && <p>No products yet.</p>}
        {launches.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between border-t py-4"
          >
            <div>
              {item.name} · {item.plan}
              {item.scheduledWeek &&
                item.scheduledWeek.getTime() > Date.now() && (
                  <span className="ml-2 rounded-full bg-orange-50 px-2 py-0.5 text-xs text-orange-700">
                    Launches {weekLabel(item.scheduledWeek.getTime())},{" "}
                    {upcomingDate.format(item.scheduledWeek)}
                  </span>
                )}
              {item.issue !== "refunded" && (
                <Link
                  className="ml-3 text-sm text-orange-600"
                  href={`/dashboard/product/${item.id}/edit`}
                >
                  Edit
                </Link>
              )}
            </div>
            {item.published ? (
              <span className="flex items-center gap-4">
                <Link
                  className="text-sm text-[#5b6272]"
                  href={`/products/${item.id}#stats`}
                >
                  {(totals.get(item.id)?.views ?? 0).toLocaleString("en-US")}{" "}
                  views ·{" "}
                  {(totals.get(item.id)?.clicks ?? 0).toLocaleString("en-US")}{" "}
                  clicks
                </Link>
                <Link href={"/products/" + item.id}>View listing ↗</Link>
              </span>
            ) : item.issue === "refunded" ? (
              <span>Not listed · Payment refunded</span>
            ) : item.issue === "removed_by_admin" ? (
              <Link href={"/products/" + item.id}>Taken down · Details</Link>
            ) : item.issue === "duplicate_after_payment" ||
              item.issue === "refunding" ? (
              <span>
                This website was listed before your payment cleared. We’ll
                refund you.
              </span>
            ) : (
              <Link href={"/products/" + item.id}>
                Awaiting payment confirmation · Preview
              </Link>
            )}
          </div>
        ))}
        <CoMakerInvites
          initial={invites.map((invite) => ({
            id: invite.id,
            accepted: !!invite.acceptedAt,
            productId: invite.product.id,
            productName: invite.product.name,
            ownerName: displayName(invite.ownerName, "A maker"),
          }))}
        />
        <section className="mt-10" aria-labelledby="directory-orders">
          <div className="flex items-center justify-between">
            <h2
              id="directory-orders"
              className="text-lg font-bold text-[#232323]"
            >
              Directory submissions
            </h2>
            <Link className="text-sm text-orange-600" href="/directories">
              Submit a product
            </Link>
          </div>
          {orders.length === 0 ? (
            <p className="mt-2 text-sm text-[#5b6272]">
              We can submit your product to hundreds of directories for you.
            </p>
          ) : (
            orders.map((order) => (
              <Link
                key={order.id}
                href={`/dashboard/directories/${order.id}`}
                className="mt-3 flex items-center justify-between gap-4 rounded-xl border border-[#e3e5ea] bg-white px-4 py-3"
              >
                <span className="flex min-w-0 items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={order.logo}
                    alt=""
                    width={32}
                    height={32}
                    className="rounded-lg"
                  />
                  <span className="truncate font-semibold text-[#232323]">
                    {order.name}
                  </span>
                </span>
                <span className="shrink-0 text-sm text-[#5b6272]">
                  {order.issue
                    ? "Refund due"
                    : order.status === "pending_payment"
                      ? "Awaiting payment"
                      : `${order.summary.live} live · ${order.summary.review} in review · ${order.summary.progress} to go`}
                </span>
              </Link>
            ))
          )}
        </section>
        <EmailSettings initial={emailPreferences} />
      </section>
    </main>
  );
}
