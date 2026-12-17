import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountShell } from "~/components/catalog/AccountShell";
import { CollectionManager } from "~/components/site/CollectionManager";
import { auth } from "~/lib/auth";
import { myCollections } from "~/server/collections";

export const metadata = {
  title: "Your lists",
  robots: { index: false, follow: false },
};

export default async function CollectionsDashboard() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in?returnTo=%2Fdashboard%2Fcollections");
  const lists = await myCollections(session.user.id);
  return (
    <AccountShell
      title="Saved & lists"
      intro="Save products to come back to, or make public lists to share."
    >
      <CollectionManager
        initial={lists.map(({ has: _has, ...list }) => list)}
      />
    </AccountShell>
  );
}
