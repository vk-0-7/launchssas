import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "~/lib/auth";
import { AdForm } from "~/components/catalog/AdForm";
export const metadata = {
  title: "Advertise your product",
  robots: { index: false, follow: false },
};
export default async function NewAd({
  searchParams,
}: {
  searchParams: Promise<{ slot?: string; preview?: string }>;
}) {
  const params = await searchParams;
  const slot = params.slot === "right" ? "right" : "left";
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user && params.preview !== "1")
    redirect(
      "/sign-in?returnTo=" +
        encodeURIComponent("/dashboard/ads/new?slot=" + slot),
    );
  return <AdForm initialSlot={slot} preview={!user} />;
}
