"use client";

import Image from "next/image";
import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const targets = [100_000, 145_000, 210_000, 285_000, 360_000, 520_000];

function formatViews(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}

export function PostPerformanceVisual({ images }: { images: string[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);
  const hasAnimated = useRef(false);
  const [counts, setCounts] = useState(() => targets.map(() => 0));
  const sourceImages = images.length ? images : ["/images/placeholder/slide-1.svg"];
  const cards = targets.map((target, index) => ({
    target,
    image: sourceImages[index % sourceImages.length]!,
  }));

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const playAnimation = () => {
      if (hasAnimated.current) return;
      hasAnimated.current = true;

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setCounts(targets);
        return;
      }

      const startedAt = performance.now();
      const stagger = 300;
      const duration = 850;
      const totalDuration = stagger * (cards.length - 1) + duration;

      const tick = (now: number) => {
        const elapsed = now - startedAt;
        setCounts(targets.map((target, index) => {
          const progress = Math.max(0, Math.min(1, (elapsed - index * stagger) / duration));
          const eased = 1 - Math.pow(1 - progress, 3);
          return Math.round(target * eased);
        }));
        if (elapsed < totalDuration) frameRef.current = window.requestAnimationFrame(tick);
      };

      frameRef.current = window.requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        playAnimation();
        observer.disconnect();
      }
    }, { threshold: 0.35 });

    observer.observe(root);
    return () => {
      observer.disconnect();
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    };
  }, [cards.length]);

  return <div className="lms-feature-visual lms-feature-packs" aria-hidden="true">
    <div ref={rootRef} className="lms-performance-grid">
      {cards.map((card, index) => <div key={`${card.image}-${index}`} className="lms-performance-post">
        <Image src={card.image} alt="" fill className="lms-performance-image" sizes="90px" quality={60} />
        <span><Play />{formatViews(counts[index] ?? 0)}</span>
      </div>)}
    </div>
  </div>;
}
