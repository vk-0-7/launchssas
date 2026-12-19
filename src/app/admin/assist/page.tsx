import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Nav } from "~/components/site/Nav";
import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { assistQueue } from "~/server/directory/assist";
import "~/styles/admin.css";

export const metadata: Metadata = {
  title: "Human checks",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/** Directories behind a CAPTCHA, to solve from any device. */
export default async function AssistList() {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user) redirect("/sign-in?returnTo=%2Fadmin%2Fassist");
  if (!isAdmin(user)) notFound();
  const waiting = await assistQueue();
  return (
    <main className="lms-page min-h-screen">
      <Nav />
      <div className="admin">
        <p className="admin-sub">
          <Link href="/admin?tab=submissions&filter=needs_manual">
            ← Submissions
          </Link>
        </p>
        <h1>Human checks</h1>
        <p className="admin-muted">
          These directories stopped at a CAPTCHA. Open one: the agent fills in
          the form in the worker’s browser and hands it to you at the check. Tap
          and type on the picture, then press Done. Each waits 48 hours before
          it’s swapped for another directory.
        </p>
        {waiting.length ? (
          <ul className="assist-list">
            {waiting.map((task) => (
              <li key={task.id}>
                <div>
                  <strong>{task.siteDomain}</strong>{" "}
                  <span className="admin-muted">for {task.order.name}</span>
                  <div className="admin-muted">
                    Swapped after {dateFormat.format(task.runAfter)} UTC
                  </div>
                </div>
                <Link
                  className="admin-button primary"
                  href={`/admin/assist/${task.id}`}
                >
                  Solve
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="admin-notice">No directories are waiting.</p>
        )}
      </div>
    </main>
  );
}
