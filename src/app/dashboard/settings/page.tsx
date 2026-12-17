import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountShell } from "~/components/catalog/AccountShell";
import { DeleteAccount } from "~/components/site/DeleteAccount";
import { EmailSettings } from "~/components/site/EmailSettings";
import { auth } from "~/lib/auth";
import { getEmailPreferences } from "~/server/email-notifications";

export const metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export default async function SettingsPage() {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user) redirect("/sign-in?returnTo=%2Fdashboard%2Fsettings");
  return (
    <AccountShell title="Settings">
      <section className="acct-card" aria-labelledby="account-title">
        <h2 id="account-title">Account</h2>
        <dl className="acct-facts">
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Name</dt>
            <dd>
              {user.name?.trim() ? user.name : "Not set"}{" "}
              <Link href="/dashboard/profile">Change</Link>
            </dd>
          </div>
        </dl>
      </section>
      <EmailSettings initial={await getEmailPreferences(user.id)} />
      <DeleteAccount />
    </AccountShell>
  );
}
