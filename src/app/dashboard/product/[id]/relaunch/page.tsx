import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { RelaunchForm } from "~/components/catalog/RelaunchForm";
import { auth } from "~/lib/auth";
import { db } from "~/server/db";
import { relaunchMessage, relaunchStatus } from "~/server/relaunch";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const metadata = {
  title: "Relaunch your product",
  robots: { index: false, follow: false },
};

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

export default async function RelaunchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user)
    redirect(
      "/sign-in?returnTo=" +
        encodeURIComponent(`/dashboard/product/${id}/relaunch`),
    );
  if (!/^[a-z0-9]{1,40}$/i.test(id)) notFound();
  const status = await relaunchStatus(id, session.user.id);
  if (
    !status.ok &&
    (status.reason === "not_found" || status.reason === "not_maker")
  )
    notFound();
  const launch = await db.productLaunch.findUniqueOrThrow({
    where: { id },
    select: { id: true, name: true },
  });
  if (!status.ok)
    return (
      <LaunchShell className="product-page">
        <article className="product list-page">
          <header className="list-head">
            <h1>Relaunch {launch.name}</h1>
            <p>{relaunchMessage(status)}</p>
          </header>
          <p>
            <Link href={`/products/${id}`}>Back to {launch.name}</Link>
          </p>
        </article>
      </LaunchShell>
    );
  return (
    <RelaunchForm
      launch={{ ...launch, lastLaunch: dateFormat.format(status.launchedAt) }}
    />
  );
}
