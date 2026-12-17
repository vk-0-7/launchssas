"use client";
import { WEEK_MS, launchWeek } from "~/lib/launch-week";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { AdSpace } from "./AdSpace";
import type { PublicAd } from "~/lib/ads";
import { DirectoryCard } from "./DirectoryCard";
import { HomeHero } from "./HomeHero";
import { LaunchHeader } from "./LaunchHeader";
import { LaunchFooter } from "./LaunchFooter";
import { RailExtras } from "./HomeMobileExtras";
import "~/styles/launches.css";
import {
  RiArrowRightLine,
  RiFireLine,
  RiMedalFill,
  RiTrophyLine,
} from "react-icons/ri";
type LastWinner = {
  id: string;
  name: string;
  tagline: string;
  logo: string;
  score: number;
};
export function Rank({ rank }: { rank: number }) {
  return rank <= 3 ? (
    <span className="medal" data-rank={rank}>
      <RiMedalFill />
      <b>{rank}</b>
    </span>
  ) : (
    <span className="rank-number">#{rank}</span>
  );
}

const AdsContext = createContext<PublicAd[]>([]);
/** Active paid ads, shared by the side rails and the mobile home layout. */
export function useActiveAds() {
  return useContext(AdsContext);
}

type FeedActions = {
  latestWeek: number;
  changeWeek: (week: number) => void;
  setCatalog: (open: boolean) => void;
};
/** Jumps to the launches, below the homepage headline. */
export function scrollToFeed() {
  document.querySelector(".weekly-feed")?.scrollIntoView();
}

export function LaunchShell({
  children,
  className = "",
  feed,
  bare = false,
}: {
  children: ReactNode;
  className?: string;
  feed?: FeedActions;
  /** No footer or mobile ad spots, for focused pages like sign-in. */
  bare?: boolean;
}) {
  const router = useRouter();
  const [ads, setAds] = useState<PublicAd[]>([]);
  const [winners, setWinners] = useState<LastWinner[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () =>
      void fetch("/api/ads/active", { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((items: PublicAd[]) => setAds(items))
        .catch(() => {
          /* Keep the ad placeholders if inventory is unavailable. */
        });
    refresh();
    const timer = setInterval(refresh, 60_000);
    void fetch("/api/launch/last-week", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((items: LastWinner[]) => setWinners(items))
      .catch(() => undefined);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  const lastWeekHref =
    "/?week=" + new Date(launchWeek() - WEEK_MS).toISOString().slice(0, 10);
  function showLastWeek() {
    if (!feed) return router.push(lastWeekHref);
    feed.changeWeek(feed.latestWeek - WEEK_MS);
    scrollToFeed();
  }

  return (
    <AdsContext.Provider value={ads}>
      <main className={`launch-page with-rails ${className}`}>
        <LaunchHeader />
        {feed && <HomeHero />}
        <aside className="left-rail" aria-label="Ads and directories">
          <AdSpace slot="left" ads={ads.filter((ad) => ad.slot === "left")} />
          <DirectoryCard />
        </aside>
        <section className="weekly-feed">
          {children}
          {/* The home feed places these itself. */}
          {!feed && !bare && (
            <>
              <RailExtras />
              <LaunchFooter />
            </>
          )}
        </section>
        <aside className="right-rail">
          <AdSpace slot="right" ads={ads.filter((ad) => ad.slot === "right")} />
          {winners.length > 0 && (
            <section className="previous">
              <button onClick={showLastWeek}>
                <RiTrophyLine />
                Last week’s best <RiArrowRightLine />
              </button>
              {winners.map((item, i) => (
                <Link key={item.id} href={"/products/" + item.id}>
                  <Image
                    unoptimized
                    src={item.logo}
                    alt=""
                    width={37}
                    height={37}
                  />
                  <div>
                    <h3>
                      {item.name}
                      <Rank rank={i + 1} />
                    </h3>
                    <p>{item.tagline}</p>
                  </div>
                  <RiFireLine />
                  {item.score}
                </Link>
              ))}
            </section>
          )}
        </aside>
      </main>
    </AdsContext.Provider>
  );
}
