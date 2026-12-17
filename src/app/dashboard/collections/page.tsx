import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CollectionManager } from "~/components/site/CollectionManager";
import { Nav } from "~/components/site/Nav";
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
    <main className="lms-page min-h-screen">
      <Nav />
      <section className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
        <h1 className="lms-display-bold text-3xl font-extrabold tracking-tight text-[#232323]">
          Your lists
        </h1>
        <p className="mt-2 text-[#5b6272]">
          Save products to come back to them, or make public lists to share.
        </p>
        <CollectionManager
          initial={lists.map(({ has: _has, ...list }) => list)}
        />
      </section>
    </main>
  );
}
