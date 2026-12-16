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
import { previousLaunches } from "~/config/launch-preview";
import { LaunchHeader } from "./LaunchHeader";
import "~/styles/launches.css";
import {
  RiArrowRightLine,
  RiArrowRightUpLine,
  RiFireLine,
  RiMedalFill,
  RiTrophyLine,
  RiRocket2Line,
} from "react-icons/ri";
export function logo(name: string, size: number) {
  return (
    <Image
      unoptimized
      src={`/launches/${name.toLowerCase().replaceAll(" ", "-")}.png`}
      alt=""
      width={size}
      height={size}
    />
  );
}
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
export function LaunchShell({
  children,
  className = "",
  feed,
}: {
  children: ReactNode;
  className?: string;
  feed?: FeedActions;
}) {
  const router = useRouter();
  const [ads, setAds] = useState<PublicAd[]>([]);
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
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  return (
    <AdsContext.Provider value={ads}>
      <main className={`launch-page with-rails ${className}`}>
        <LaunchHeader home={!!feed} />
        <aside className="left-rail" aria-label="Advertising">
          <AdSpace slot="left" ads={ads.filter((ad) => ad.slot === "left")} />
        </aside>
        <section className="weekly-feed">{children}</section>
        <aside className="right-rail">
          <div className="rail-tools">
            <Link className="directory-launch-cta" href="/directories">
              <RiRocket2Line aria-hidden="true" />
              <span>
                Launch on <strong>200+</strong> directories
              </span>
              <RiArrowRightUpLine aria-hidden="true" />
            </Link>
          </div>
          <AdSpace slot="right" ads={ads.filter((ad) => ad.slot === "right")} />
          <section className="previous">
            <button
              onClick={() => {
                if (!feed)
                  return router.push(
                    "/?week=" +
                      new Date(launchWeek() - WEEK_MS)
                        .toISOString()
                        .slice(0, 10),
                  );
                feed.changeWeek(feed.latestWeek - WEEK_MS);
                window.scrollTo(0, 0);
              }}
            >
              <RiTrophyLine />
              Last week’s best <RiArrowRightLine />
            </button>
            {previousLaunches.map(([name, description, score], i) => (
              <a
                key={name}
                href={
                  "https://www.scrolllaunch.com/products/" + name.toLowerCase()
                }
              >
                {logo(name, 37)}
                <div>
                  <h3>
                    {name}
                    <Rank rank={i + 1} />
                  </h3>
                  <p>{description}</p>
                </div>
                <RiFireLine />
                {score}
              </a>
            ))}
          </section>
        </aside>
      </main>
    </AdsContext.Provider>
  );
}
