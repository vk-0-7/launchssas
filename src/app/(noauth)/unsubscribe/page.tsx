import type { Metadata } from "next";
import { Nav } from "~/components/site/Nav";
import { UnsubscribeForm } from "~/components/site/UnsubscribeForm";
import { verifyUnsubscribeToken } from "~/server/email-notifications";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
};

const LABELS = {
  comments: "emails about new comments on your launches",
  milestones: "emails about upvote milestones and weekly rankings",
  digest: "the weekly winners email",
  reports: "the weekly report on your launches",
  offers: "emails about our directory submission service",
};

/**
 * Asks before unsubscribing, so link scanners that open every link in an
 * email can't unsubscribe anyone.
 */
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ u?: string; s?: string; t?: string }>;
}) {
  const { u = "", s = "", t = "" } = await searchParams;
  const valid =
    typeof u === "string" &&
    typeof s === "string" &&
    typeof t === "string" &&
    u.length > 0 &&
    verifyUnsubscribeToken(u, s, t);
  return (
    <main className="lms-page min-h-screen">
      <Nav />
      <section className="mx-auto w-full max-w-lg px-5 py-16 text-center">
        <h1 className="lms-display-bold text-3xl font-extrabold tracking-tight text-[#232323]">
          Email preferences
        </h1>
        {valid ? (
          <UnsubscribeForm
            query={new URLSearchParams({ u, s, t }).toString()}
            label={LABELS[s]}
          />
        ) : (
          <p className="mt-4 text-[#5b6272]">
            This unsubscribe link is invalid or incomplete. You can change your
            email settings from your dashboard.
          </p>
        )}
      </section>
    </main>
  );
}
