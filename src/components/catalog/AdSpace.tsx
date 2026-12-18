"use client";
import { AdArtwork } from "./AdArtwork";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { RiMegaphoneLine, RiArrowRightUpLine } from "react-icons/ri";
import type { AdSlot, PublicAd } from "~/lib/ads";
import { beacon, firstThisSession, firstToday } from "./LaunchTracking";

const track = (id: string, event: "view" | "click") =>
  beacon(`/api/ads/${id}/track?event=${event}`);

/**
 * Counts a view once the ad is at least half on screen, once per browser per
 * day. A hidden sidebar (small screens) never counts.
 */
function useAdView(id: string | undefined) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!id || !element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        if (firstToday(`lms-ad-view:${id}`)) track(id, "view");
      },
      { threshold: 0.5 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [id]);
  return ref;
}
export function AdSpace({ slot, ads }: { slot: AdSlot; ads: PublicAd[] }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (ads.length < 2) return;
    const timer = setInterval(() => setIndex((i) => i + 1), 20000);
    return () => clearInterval(timer);
  }, [ads.length]);
  const ad = ads[index % ads.length];
  const ref = useAdView(ad?.id);
  if (ad)
    return (
      <a
        ref={ref}
        onClick={() => {
          if (firstThisSession(`lms-ad-click:${ad.id}`)) track(ad.id, "click");
        }}
        className={`rail-card sidebar-ad paid-sidebar-ad ${ad.previewImage ? "with-preview-image" : ""}`}
        href={ad.website}
        target="_blank"
        rel="sponsored nofollow noopener noreferrer"
      >
        <small className="ad-sponsor-label">Sponsored</small>
        <AdArtwork
          logo={ad.logo}
          previewImage={ad.previewImage}
          name={ad.name}
        />
        <strong>{ad.name}</strong>
        <p>{ad.tagline}</p>
        <span className="sidebar-ad-action">
          Visit website <RiArrowRightUpLine />
        </span>
      </a>
    );
  return (
    <Link
      className="rail-card sidebar-ad"
      href={"/dashboard/ads/new?slot=" + slot}
      aria-label={"Advertise in the " + slot + " sidebar for $4.99 per week"}
    >
      <RiMegaphoneLine className="promo-icon" />
      <strong>Your ad here</strong>
      <p>Reach founders and builders</p>
      <span className="sidebar-ad-price">
        $4.99<small>/week</small>
      </span>
      <span className="sidebar-ad-action">
        Advertise your product <RiArrowRightUpLine />
      </span>
    </Link>
  );
}
