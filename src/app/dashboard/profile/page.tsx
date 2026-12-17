import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountShell } from "~/components/catalog/AccountShell";
import { ProfileForm } from "~/components/site/ProfileForm";
import { auth } from "~/lib/auth";
import { db } from "~/server/db";

export const metadata = {
  title: "Your profile",
  robots: { index: false, follow: false },
};

export default async function ProfilePage() {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user) redirect("/sign-in?returnTo=%2Fdashboard%2Fprofile");
  const [profile, live] = await Promise.all([
    db.makerProfile.findUnique({
      where: { userId: user.id },
      select: {
        bio: true,
        website: true,
        x: true,
        github: true,
        linkedin: true,
      },
    }),
    db.productLaunch.count({ where: { userId: user.id, published: true } }),
  ]);
  return (
    <AccountShell
      title="Profile"
      intro={
        live
          ? "This is what people see on your maker page."
          : "Your maker page goes public with your first launch."
      }
      actions={
        live > 0 && (
          <Link className="acct-button" href={`/makers/${user.id}`}>
            View public page
          </Link>
        )
      }
    >
      <ProfileForm
        image={user.image ?? null}
        initial={{
          name: user.name ?? "",
          bio: "",
          website: "",
          x: "",
          github: "",
          linkedin: "",
          ...profile,
        }}
      />
    </AccountShell>
  );
}
