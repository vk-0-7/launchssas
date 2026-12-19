import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { OrderDashboard } from "~/components/order/OrderDashboard";
import { auth } from "~/lib/auth";
import { loadDashboard } from "~/server/directory/dashboard";

export const metadata = {
  title: "Directory submissions",
  robots: { index: false, follow: false },
};

export default async function DirectoryOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ upgraded?: string }>;
}) {
  const { id } = await params;
  const { upgraded } = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user)
    redirect(
      "/sign-in?returnTo=" + encodeURIComponent(`/dashboard/directories/${id}`),
    );
  const order = await loadDashboard(id, session.user.id);
  if (!order) notFound();
  return <OrderDashboard order={order} upgrading={upgraded === "1"} />;
}
