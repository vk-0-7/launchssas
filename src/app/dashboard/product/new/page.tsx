import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "~/lib/auth";
import { LAUNCH_PLAN_IDS } from "~/config/pricing";
import { LaunchForm } from "~/components/catalog/LaunchForm";
export const metadata = {
  title: "Add a product",
  robots: { index: false, follow: false },
};
export default async function NewProduct({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; plan?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  const params = await searchParams;
  // Links use ?plan=free, ?plan=premium or ?plan=bundle.
  const plan = LAUNCH_PLAN_IDS.find((id) => id.toLowerCase() === params.plan);
  if (!session?.user && params.preview !== "1")
    redirect(
      "/sign-in?returnTo=" +
        encodeURIComponent(
          "/dashboard/product/new" +
            (plan ? "?plan=" + plan.toLowerCase() : ""),
        ),
    );
  return (
    <LaunchForm preview={!session?.user} initialPlan={plan ?? "Premium"} />
  );
}
