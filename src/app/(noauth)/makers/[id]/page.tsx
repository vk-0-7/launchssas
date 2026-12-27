import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RiChat3Line, RiVerifiedBadgeFill } from "react-icons/ri";
import { headers } from "next/headers";
import { cache } from "react";
import { FollowButton } from "~/components/catalog/FollowButton";
import { auth } from "~/lib/auth";
import { followState } from "~/server/follows";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { PROFILE_LINKS } from "~/lib/maker-profile";
import { displayName } from "~/lib/display-name";
import { launchWeek, weekLabel } from "~/lib/launch-week";
import { cachedMaker } from "~/server/catalog-cache";
import { loadMaker } from "~/server/makers";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const dynamic = "force-dynamic";

const joined = new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const viewer = cache(
  async () => (await auth.api.getSession({ headers: await headers() }))?.user,
);

/** Signed-in people see live data; everyone else the shared cached copy. */
const load = cache(async (id: string) => {
  const viewerId = (await viewer())?.id;
  if (!viewerId) return cachedMaker(id);
  const maker = await loadMaker(id);
  return maker && { maker, follow: await followState(maker.id, viewerId) };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const maker = (await load((await params).id))?.maker;
  if (!maker) return { robots: { index: false, follow: false } };
  const name = displayName(maker.name, "Maker");
  const names = maker.launches.map((launch) => launch.name);
  return {
    title: `${name} on GetLaunched`,
    description: maker.makerProfile?.bio.length
      ? maker.makerProfile.bio
      : `Products launched by ${name}: ${names.slice(0, 5).join(", ")}.`,
    alternates: { canonical: `/makers/${maker.id}` },
  };
}

export default async function MakerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const loaded = await load((await params).id);
  if (!loaded) notFound();
  const { maker, follow } = loaded;
  const viewerId = (await viewer())?.id;
  const name = displayName(maker.name, "Maker");
  const links = PROFILE_LINKS.filter((link) => maker.makerProfile?.[link.key]);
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
            {maker.makerProfile?.bio && (
              <p className="maker-bio">{maker.makerProfile.bio}</p>
            )}
            {links.length > 0 && (
              <p className="maker-links">
                {links.map((link) => (
                  <a
                    key={link.key}
                    href={maker.makerProfile![link.key]}
                    target="_blank"
                    rel="nofollow ugc noopener"
                  >
                    {link.label}
                  </a>
                ))}
              </p>
            )}
            {viewerId === maker.id && (
              <p>
                <Link className="maker-edit" href="/dashboard/profile">
                  Edit your profile
                </Link>
              </p>
            )}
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
    </LaunchShell>
  );
}
