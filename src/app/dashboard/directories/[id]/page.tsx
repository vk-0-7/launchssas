import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Nav } from "~/components/site/Nav";
import { ListingEmailSetup } from "~/components/site/ListingEmailSetup";
import { OrderTasks, PaymentPending } from "~/components/site/OrderTasks";
import { reasonText } from "~/config/directory-reasons";
import { auth } from "~/lib/auth";
import {
  ensureInbox,
  inboxAddress,
  recentInboxMail,
} from "~/server/directory/inbox";
import { loadOrder, taskGroup } from "~/server/directory/orders";

export const metadata = {
  title: "Directory submissions",
  robots: { index: false, follow: false },
};

export default async function DirectoryOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user)
    redirect(
      "/sign-in?returnTo=" + encodeURIComponent(`/dashboard/directories/${id}`),
    );
  const order = await loadOrder(id, session.user.id);
  if (!order) notFound();
  const inbox = await ensureInbox(session.user.id);
  const mail = await recentInboxMail(session.user.id);

  const tasks = order.tasks.map((task) => ({
    id: task.id,
    site: task.siteName,
    domain: task.siteDomain,
    group: taskGroup(task.status),
    status: task.status,
    reason: reasonText(task.reason),
    note: task.note,
    listingUrl: task.listingUrl,
    updatedAt: task.updatedAt.toISOString(),
  }));
  const count = (group: string) =>
    tasks.filter((task) => task.group === group).length;
  const done = count("live") + count("review") + count("failed");
  const waitingForEmail =
    order.status === "paid" && inbox.status !== "verified";

  return (
    <main className="lms-page min-h-screen">
      <Nav />
      <section className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8">
        <Link className="text-sm text-[#5b6272]" href="/dashboard">
          ← Dashboard
        </Link>
        <header className="mt-4 flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={order.logo}
            alt=""
            width={56}
            height={56}
            className="rounded-xl border border-[#e3e5ea]"
          />
          <div className="min-w-0">
            <h1 className="lms-display-bold text-2xl font-extrabold tracking-tight text-[#232323] md:text-3xl">
              {order.name}
            </h1>
            <p className="truncate text-sm text-[#5b6272]">{order.website}</p>
            <p className="text-sm text-[#5b6272]">
              {order.directoryLimit} directory submissions · $
              {order.priceCents / 100} one-time
            </p>
          </div>
        </header>

        {order.issue === "duplicate_after_payment" ? (
          <p className="mt-8 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
            Someone else ordered submissions for this website just before your
            payment went through, so we won’t submit it twice. We’ll refund your
            payment. Contact us if the website is yours.
          </p>
        ) : order.status === "pending_payment" ? (
          <PaymentPending />
        ) : (
          <>
            {waitingForEmail && (
              <ListingEmailSetup
                initial={{
                  address: inboxAddress(inbox.token),
                  listingEmail: inbox.listingEmail,
                  status: inbox.status,
                  verifySentAt: inbox.verifySentAt?.toISOString() ?? null,
                  mail: mail.map((m) => ({
                    ...m,
                    codes: m.codes as string[],
                    receivedAt: m.receivedAt.toISOString(),
                  })),
                }}
              />
            )}
            <div className="mt-8 rounded-2xl border border-[#e3e5ea] bg-white p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold text-[#232323]">
                  {waitingForEmail
                    ? "Waiting for your listing email"
                    : order.completedAt
                      ? "All submissions finished"
                      : "Submitting to directories"}
                </h2>
                <span className="text-sm text-[#5b6272]">
                  {done} of {tasks.length} done
                </span>
              </div>
              <progress
                className="order-progress mt-3 w-full"
                value={done}
                max={tasks.length || 1}
                aria-label="Directories finished"
              />
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ["Live", count("live")],
                    ["In review", count("review")],
                    ["In progress", count("progress")],
                    ["Couldn’t list", count("failed")],
                  ] as const
                ).map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-[#eceef2] px-3 py-2"
                  >
                    <dt className="text-xs text-[#5b6272]">{label}</dt>
                    <dd className="text-xl font-bold text-[#232323]">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-[#5b6272]">
                Listing links carry <code>utm_medium=directory</code> so
                directory visits show up in your analytics. Directories review
                submissions on their own schedule; we check submitted listings
                and mark them live when they appear.
              </p>
            </div>
            <OrderTasks tasks={tasks} />
          </>
        )}
      </section>
    </main>
  );
}
