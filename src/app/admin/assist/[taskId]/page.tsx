import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Nav } from "~/components/site/Nav";
import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { AssistConsole } from "../AssistConsole";
import "~/styles/admin.css";

export const metadata: Metadata = {
  title: "Solve a human check",
  robots: { index: false, follow: false },
};

/** The worker's browser, live, for passing one directory's human check. */
export default async function AssistTask({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = await params;
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user)
    redirect(
      "/sign-in?returnTo=" + encodeURIComponent(`/admin/assist/${taskId}`),
    );
  if (!isAdmin(user) || !/^[a-z0-9]{1,40}$/i.test(taskId)) notFound();
  return (
    <main className="lms-page min-h-screen">
      <Nav />
      <div className="admin">
        <p className="admin-sub">
          <Link href="/admin/assist">← Human checks</Link>
        </p>
        <AssistConsole key={taskId} taskId={taskId} />
      </div>
    </main>
  );
}
