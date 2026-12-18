import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AdForm } from "~/components/catalog/AdForm";
import { auth } from "~/lib/auth";
import { db } from "~/server/db";

export const metadata = {
  title: "Edit your ad",
  robots: { index: false, follow: false },
};

export default async function EditAd({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user)
    redirect(
      "/sign-in?returnTo=" + encodeURIComponent(`/dashboard/ads/${id}/edit`),
    );
  const ad = await db.adBooking.findFirst({
    where: { id, userId: user.id, status: { not: "checkout_failed" } },
    select: {
      id: true,
      website: true,
      name: true,
      tagline: true,
      description: true,
      logo: true,
      previewImage: true,
      slot: true,
    },
  });
  if (!ad) notFound();
  return (
    <AdForm
      initialSlot={ad.slot === "right" ? "right" : "left"}
      ad={{ ...ad, slot: ad.slot === "right" ? "right" : "left" }}
    />
  );
}
