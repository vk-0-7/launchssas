"use client";
import { AdArtwork } from "./AdArtwork";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RiMegaphoneLine, RiArrowRightUpLine } from "react-icons/ri";
import type { AdSlot, PublicAd } from "~/lib/ads";
export function AdSpace({ slot, ads }: { slot: AdSlot; ads: PublicAd[] }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (ads.length < 2) return;
    const timer = setInterval(() => setIndex((i) => i + 1), 20000);
    return () => clearInterval(timer);
  }, [ads.length]);
  const ad = ads[index % ads.length];
  if (ad)
    return (
      <a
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
