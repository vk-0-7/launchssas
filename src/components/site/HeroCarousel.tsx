"use client";

import Image from "next/image";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  Music2,
  Share2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const AUTOPLAY_DELAY_MS = 5_000;
const SWIPE_THRESHOLD_PX = 42;

function wrapIndex(index: number, length: number) {
  if (length <= 0) return 0;
  return (index + length) % length;
}

function cardPosition(index: number, activeIndex: number, length: number) {
  if (index === activeIndex) return "is-active";
  if (index === wrapIndex(activeIndex - 1, length)) return "is-previous";
  if (index === wrapIndex(activeIndex + 1, length)) return "is-next";
  return "is-hidden";
}

function compactMetric(value: number) {
  if (value < 1_000) return String(value);
  const compact = value / 1_000;
  return `${compact >= 100 ? Math.round(compact) : compact.toFixed(1).replace(".0", "")}K`;
}

function engagementForSlide(index: number) {
  return {
    likes: compactMetric(120_000 + ((index * 173_411 + 47_293) % 780_001)),
    comments: compactMetric(1_800 + ((index * 7_919 + 2_347) % 46_201)),
    saves: compactMetric(9_000 + ((index * 18_713 + 6_821) % 111_001)),
    shares: compactMetric(1_200 + ((index * 5_129 + 1_043) % 30_801)),
  };
}

export function HeroCarousel({ images }: { images: string[] }) {
  const uniqueImages = useMemo(() => [...new Set(images)], [images]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const pointerStart = useRef<number | null>(null);

  const show = (direction: -1 | 1) => {
    setActiveIndex((current) =>
      wrapIndex(current + direction, uniqueImages.length),
    );
  };

  useEffect(() => {
    if (paused || uniqueImages.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setInterval(() => {
      setActiveIndex((current) => wrapIndex(current + 1, uniqueImages.length));
    }, AUTOPLAY_DELAY_MS);

    return () => window.clearInterval(timer);
  }, [paused, uniqueImages.length]);

  useEffect(() => {
    setActiveIndex((current) =>
      Math.min(current, Math.max(0, uniqueImages.length - 1)),
    );
  }, [uniqueImages.length]);

  if (!uniqueImages.length) return null;

  return (
    <section
      className="lms-carousel-window"
      aria-roledescription="carousel"
      aria-label="Slideshow examples"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setPaused(false);
      }}
    >
      <div
        className="lms-carousel-stage"
        onPointerDown={(event) => {
          pointerStart.current = event.clientX;
          setPaused(true);
        }}
        onPointerUp={(event) => {
          if (pointerStart.current == null) return;
          const delta = event.clientX - pointerStart.current;
          pointerStart.current = null;
          if (Math.abs(delta) >= SWIPE_THRESHOLD_PX) show(delta > 0 ? -1 : 1);
        }}
        onPointerCancel={() => {
          pointerStart.current = null;
        }}
      >
        {uniqueImages.map((image, index) => {
          const position = cardPosition(
            index,
            activeIndex,
            uniqueImages.length,
          );
          const isActive = position === "is-active";
          const engagement = engagementForSlide(index);

          return (
            <figure
              key={image}
              className={`lms-carousel-card ${position}`}
              aria-hidden={!isActive}
            >
              <Image
                src={image}
                alt={isActive ? `Slideshow example ${index + 1}` : ""}
                fill
                className="lms-carousel-card-image"
                sizes="(min-width: 768px) 240px, 184px"
                priority={index < 3}
              />
              {isActive ? (
                <div className="lms-carousel-tiktok-ui" aria-hidden="true">
                  <div className="lms-carousel-tiktok-actions">
                    <span className="lms-carousel-tiktok-avatar">S</span>
                    <span>
                      <Heart />
                      <small>{engagement.likes}</small>
                    </span>
                    <span>
                      <MessageCircle />
                      <small>{engagement.comments}</small>
                    </span>
                    <span>
                      <Bookmark />
                      <small>{engagement.saves}</small>
                    </span>
                    <span>
                      <Share2 />
                      <small>{engagement.shares}</small>
                    </span>
                  </div>
                  <div className="lms-carousel-tiktok-meta">
                    <strong>@getlaunched</strong>
                    <p>Listed on 100+ directories from one product URL.</p>
                    <span>
                      <Music2 /> GetLaunched
                    </span>
                  </div>
                </div>
              ) : null}
            </figure>
          );
        })}
      </div>

      <div className="lms-carousel-controls">
        <button
          type="button"
          onClick={() => show(-1)}
          aria-label="Show previous image"
          disabled={uniqueImages.length < 2}
        >
          <ChevronLeft aria-hidden="true" />
        </button>

        <div
          className="lms-carousel-progress"
          role="progressbar"
          aria-label="Slideshow carousel progress"
          aria-valuemin={1}
          aria-valuemax={uniqueImages.length}
          aria-valuenow={activeIndex + 1}
        >
          <div>
            <i
              style={{
                width: `${((activeIndex + 1) / uniqueImages.length) * 100}%`,
              }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => show(1)}
          aria-label="Show next image"
          disabled={uniqueImages.length < 2}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
