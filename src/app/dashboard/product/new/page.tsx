import { headers } from "next/headers";
import { auth } from "~/lib/auth";
import { LAUNCH_PLAN_IDS } from "~/config/pricing";
import { LaunchForm } from "~/components/catalog/LaunchForm";
export const metadata = {
  title: "Add a product",
  robots: { index: false, follow: false },
};
/**
 * Open to everyone: a guest pastes their URL and fills the listing first, and
 * signs in only when they press launch (the form keeps their draft meanwhile).
 */
export default async function NewProduct({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  const params = await searchParams;
  // Links use ?plan=free, ?plan=premium or ?plan=bundle.
  const plan = LAUNCH_PLAN_IDS.find((id) => id.toLowerCase() === params.plan);
  return (
    <LaunchForm signedIn={!!session?.user} initialPlan={plan ?? "Premium"} />
  );
}
