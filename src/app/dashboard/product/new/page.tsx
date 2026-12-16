import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "~/lib/auth";
import { LaunchForm } from "~/components/catalog/LaunchForm";
export const metadata = {
  title: "Add a product",
  robots: { index: false, follow: false },
};
export default async function NewProduct({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user && (await searchParams).preview !== "1")
    redirect("/sign-in?returnTo=%2Fdashboard%2Fproduct%2Fnew");
  return <LaunchForm preview={!session?.user} />;
}
