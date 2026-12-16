import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { EditLaunchForm } from "~/components/catalog/EditLaunchForm";
import { auth } from "~/lib/auth";
import { detailsSchema } from "~/lib/launch";
import { db } from "~/server/db";

export const metadata = {
  title: "Edit your launch",
  robots: { index: false, follow: false },
};

export default async function EditLaunchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user)
    redirect(
      "/sign-in?returnTo=" +
        encodeURIComponent(`/dashboard/product/${id}/edit`),
    );
  const launch = /^[a-z0-9]{1,40}$/i.test(id)
    ? await db.productLaunch.findFirst({
        where: {
          id,
          userId: session.user.id,
          OR: [{ issue: null }, { issue: { not: "refunded" } }],
        },
        select: {
          id: true,
          name: true,
          tagline: true,
          website: true,
          logo: true,
          gallery: true,
          details: true,
        },
      })
    : null;
  if (!launch) notFound();
  return (
    <EditLaunchForm
      launch={{ ...launch, details: detailsSchema.parse(launch.details) }}
    />
  );
}
