import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RiChat3Line, RiVerifiedBadgeFill } from "react-icons/ri";
import { headers } from "next/headers";
import { FollowButton } from "~/components/catalog/FollowButton";
import { LaunchFooter } from "~/components/catalog/LaunchFooter";
import { auth } from "~/lib/auth";
import { followState } from "~/server/follows";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { displayName } from "~/lib/display-name";
import { launchWeek, weekLabel } from "~/lib/launch-week";
import { loadMaker } from "~/server/makers";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const dynamic = "force-dynamic";

const joined = new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const maker = await loadMaker((await params).id);
  if (!maker) return { robots: { index: false, follow: false } };
  const name = displayName(maker.name, "Maker");
  const names = maker.launches.map((launch) => launch.name);
  return {
    title: `${name} on GetLaunched`,
    description: `Products launched by ${name}: ${names.slice(0, 5).join(", ")}.`,
    alternates: { canonical: `/makers/${maker.id}` },
  };
}

export default async function MakerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const maker = await loadMaker((await params).id);
  if (!maker) notFound();
  const session = await auth.api.getSession({ headers: await headers() });
  const viewerId = session?.user?.id;
  const follow = await followState(maker.id, viewerId);
  const name = displayName(maker.name, "Maker");
  const upvotes = maker.launches.reduce((sum, launch) => sum + launch.score, 0);
  return (
    <LaunchShell className="product-page">
      <article className="product maker-profile">
        <div className="maker-head">
          {maker.image ? (
            <Image
              className="maker-avatar"
              src={maker.image}
              alt=""
              width={84}
              height={84}
              unoptimized
            />
          ) : (
            <span className="maker-avatar" aria-hidden="true">
              {name[0]!.toUpperCase()}
            </span>
          )}
          <div>
            <h1>{name}</h1>
            <p>
              Maker since {joined.format(maker.createdAt)} ·{" "}
              {maker.launches.length}{" "}
              {maker.launches.length === 1 ? "launch" : "launches"} ·{" "}
              {upvotes.toLocaleString("en-US")}{" "}
              {upvotes === 1 ? "upvote" : "upvotes"}
            </p>
            {viewerId !== maker.id && (
              <FollowButton
                makerId={maker.id}
                signedIn={!!viewerId}
                following={follow.following}
                followers={follow.followers}
              />
            )}
          </div>
        </div>
        <section className="product-tool" aria-labelledby="launches-title">
          <h2 id="launches-title">Launches</h2>
          <ul className="maker-launches">
            {maker.launches.map((launch) => (
              <li key={launch.id}>
                <Link href={`/products/${launch.id}`}>
                  <Image
                    src={launch.logo}
                    alt=""
                    width={52}
                    height={52}
                    unoptimized
                  />
                  <span>
                    <strong>
                      {launch.name}
                      {launch.plan !== "Free" && (
                        <RiVerifiedBadgeFill aria-label="Featured launch" />
                      )}
                    </strong>
                    <small>{launch.tagline}</small>
                    {launch.launchedAt && (
                      <small>{weekLabel(launchWeek(launch.launchedAt))}</small>
                    )}
                  </span>
                  <span className="maker-launch-stats">
                    <b>▲ {launch.score.toLocaleString("en-US")}</b>
                    <small>
                      <RiChat3Line aria-hidden="true" /> {launch.comments}
                    </small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </article>
      <LaunchFooter />
    </LaunchShell>
  );
}
