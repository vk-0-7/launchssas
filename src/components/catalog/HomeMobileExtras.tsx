"use client";
import "~/styles/home-mobile.css";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { RiArrowRightUpLine, RiCloseLine, RiTrophyLine } from "react-icons/ri";
import { AD_PRICE_CENTS, type AdSlot, type PublicAd } from "~/lib/ads";
import { AdArtwork } from "./AdArtwork";
import { trackAdClick, useAdView } from "./AdSpace";
import { DirectoryCard } from "./DirectoryCard";
import { Rank, useActiveAds } from "./LaunchShell";

export type Winner = {
  key: string;
  name: string;
  description: string;
  href: string | null;
  icon: ReactNode;
};

const SLOTS: AdSlot[] = ["left", "right"];
const PRICE = "$" + (AD_PRICE_CENTS / 100).toFixed(2);
const DISMISSED_KEY = "lms_sticky_ad_dismissed";

/**
 * Below the desktop breakpoint, the side rails are hidden and their content
 * (ads, directory card, last week's winners) follows the feed instead.
 */
export function HomeMobileExtras({
  winners,
  onFullBoard,
  weekLink,
}: {
  winners: Winner[];
  onFullBoard: () => void;
  /** False when there is no other week to go to. */
  weekLink: { label: string; onClick: () => void } | false;
}) {
  const ads = useActiveAds();

  return (
    <div className="home-mobile">
      {weekLink && (
        <button className="home-mobile-week" onClick={weekLink.onClick}>
          {weekLink.label}
        </button>
      )}

      <AdSpots />

      {winners.length > 0 && (
        <section className="home-mobile-winners">
          <div className="winners-head">
            <h2>
              <RiTrophyLine aria-hidden="true" />
              Last week’s winners
            </h2>
            <button onClick={onFullBoard}>Full board</button>
          </div>
          <ol>
            {winners.map((item, index) => {
              const body = (
                <>
                  <Rank rank={index + 1} />
                  {item.icon}
                  <div>
                    <h3>{item.name}</h3>
                    <p>{item.description}</p>
                  </div>
                </>
              );
              return (
                <li key={item.key}>
                  {item.href ? (
                    <Link className="winner" href={item.href}>
                      {body}
                    </Link>
                  ) : (
                    <div className="winner">{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
      <StickyAd ads={ads} />
    </div>
  );
}

/** One paid ad in the list; counts its views and clicks like the rails do. */
function SpotAd({ ad }: { ad: PublicAd }) {
  const ref = useAdView(ad.id);
  return (
    <a
      ref={ref}
      className="spot-row"
      href={ad.website}
      target="_blank"
      rel="sponsored nofollow noopener noreferrer"
      onClick={() => trackAdClick(ad.id)}
    >
      <AdArtwork logo={ad.logo} name={ad.name} />
      <span className="spot-copy">
        <strong>{ad.name}</strong>
        <span>{ad.tagline}</span>
      </span>
      <RiArrowRightUpLine aria-hidden="true" />
    </a>
  );
}

/** Ad spots and the directory button, shown in place of the side rails. */
function AdSpots() {
  const ads = useActiveAds();
  const open = SLOTS.map((slot, index) => ({ slot, spot: index + 1 })).filter(
    ({ slot }) => !ads.some((ad) => ad.slot === slot),
  );
  return (
    <>
      <section className="home-mobile-spots" aria-labelledby="spots-title">
        <header>
          <h2 id="spots-title">Sponsored</h2>
          <Link href={"/dashboard/ads/new?slot=" + (open[0]?.slot ?? "left")}>
            Advertise here
          </Link>
        </header>
        {ads.map((ad) => (
          <SpotAd key={ad.id} ad={ad} />
        ))}
        {open.length > 0 && (
          <div className="spot-open-grid">
            {open.map(({ slot, spot }) => (
              <Link
                key={slot}
                className="spot-open"
                href={"/dashboard/ads/new?slot=" + slot}
                aria-label={`Ad spot ${spot} is open. Advertise for ${PRICE} a week`}
              >
                <strong>Spot {spot} open</strong>
                <span>
                  <b>{PRICE}</b>/week
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <DirectoryCard />
    </>
  );
}

function StickyAd({ ads }: { ads: PublicAd[] }) {
  // Starts hidden so the server render matches; shown after reading storage.
  const [dismissed, setDismissed] = useState(true);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    setDismissed(sessionStorage.getItem(DISMISSED_KEY) === "1");
  }, []);
  useEffect(() => {
    if (ads.length < 2) return;
    const timer = setInterval(() => setIndex((i) => i + 1), 20000);
    return () => clearInterval(timer);
  }, [ads.length]);
  const ad = ads[index % ads.length];
  const ref = useAdView<HTMLElement>(dismissed ? undefined : ad?.id);
  if (dismissed || !ad) return null;
  return (
    <aside ref={ref} className="sticky-ad" aria-label="Sponsored">
      <AdArtwork logo={ad.logo} name={ad.name} />
      <div>
        <p>
          <strong>{ad.name}</strong>
          <small>Sponsored</small>
        </p>
        <p>{ad.tagline}</p>
      </div>
      <a
        className="sticky-ad-visit"
        href={ad.website}
        onClick={() => trackAdClick(ad.id)}
        target="_blank"
        rel="sponsored nofollow noopener noreferrer"
      >
        Visit <RiArrowRightUpLine aria-hidden="true" />
      </a>
      <button
        className="sticky-ad-close"
        aria-label="Hide this ad"
        onClick={() => {
          sessionStorage.setItem(DISMISSED_KEY, "1");
          setDismissed(true);
        }}
      >
        <RiCloseLine />
      </button>
    </aside>
  );
}
