"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { wrapTestimonialMarqueePosition } from "~/lib/testimonial-marquee";

type Testimonial = {
  key: string;
  quote: string;
  name: string;
  meta: string;
  photoUrl: string | null;
  initials: string;
};

const AUTO_SCROLL_PIXELS_PER_MILLISECOND = 0.024;
const RESUME_DELAY_MILLISECONDS = 8_000;

export function TestimonialsMarquee({
  testimonials,
  proofImages,
}: {
  testimonials: Testimonial[];
  proofImages: string[];
}) {
  const marqueeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const marquee = marqueeRef.current;
    if (!marquee) return;

    const mobile = window.matchMedia("(max-width: 640px)");
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    let frame = 0;
    let previousTime = performance.now();
    let interacting = false;
    let resumeAfter = 0;
    let loopStart = 0;
    let loopWidth = 0;

    const measureLoop = () => {
      const originalSet = marquee.querySelector<HTMLElement>(
        ".lms-testimonial-set:not(.is-clone)",
      );
      const followingSet = originalSet?.nextElementSibling as HTMLElement | null;

      loopStart = originalSet?.offsetLeft ?? 0;
      loopWidth = followingSet
        ? followingSet.offsetLeft - loopStart
        : (originalSet?.offsetWidth ?? 0);

      if (mobile.matches && !reducedMotion.matches && loopWidth > 0) {
        marquee.scrollLeft = loopStart;
      }
    };

    const keepScrollInsideLoop = () => {
      if (loopWidth <= 0) return;
      const wrappedPosition = wrapTestimonialMarqueePosition(
        marquee.scrollLeft,
        loopStart,
        loopWidth,
      );
      if (wrappedPosition !== marquee.scrollLeft)
        marquee.scrollLeft = wrappedPosition;
    };

    const beginInteraction = () => {
      interacting = true;
      resumeAfter = Number.POSITIVE_INFINITY;
    };
    const finishInteraction = () => {
      if (!interacting) return;
      interacting = false;
      resumeAfter = performance.now() + RESUME_DELAY_MILLISECONDS;
    };
    const pauseForReading = () => {
      resumeAfter = performance.now() + RESUME_DELAY_MILLISECONDS;
    };
    const animate = (time: number) => {
      if (mobile.matches && !reducedMotion.matches) {
        keepScrollInsideLoop();
        if (!interacting && time >= resumeAfter && loopWidth > 0) {
          marquee.scrollLeft +=
            Math.min(time - previousTime, 50) *
            AUTO_SCROLL_PIXELS_PER_MILLISECOND;
          keepScrollInsideLoop();
        }
      }
      previousTime = time;
      frame = window.requestAnimationFrame(animate);
    };

    marquee.addEventListener("pointerdown", beginInteraction, {
      passive: true,
    });
    window.addEventListener("pointerup", finishInteraction, { passive: true });
    window.addEventListener("pointercancel", finishInteraction, {
      passive: true,
    });
    marquee.addEventListener("keydown", pauseForReading);
    marquee.addEventListener("focusin", pauseForReading);
    const resizeObserver = new ResizeObserver(measureLoop);
    resizeObserver.observe(marquee);
    mobile.addEventListener("change", measureLoop);
    reducedMotion.addEventListener("change", measureLoop);
    measureLoop();
    frame = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(frame);
      marquee.removeEventListener("pointerdown", beginInteraction);
      window.removeEventListener("pointerup", finishInteraction);
      window.removeEventListener("pointercancel", finishInteraction);
      marquee.removeEventListener("keydown", pauseForReading);
      marquee.removeEventListener("focusin", pauseForReading);
      resizeObserver.disconnect();
      mobile.removeEventListener("change", measureLoop);
      reducedMotion.removeEventListener("change", measureLoop);
    };
  }, []);

  return (
    <div
      ref={marqueeRef}
      className="lms-testimonial-marquee"
      role="region"
      aria-label="Testimonials. Swipe left or right to browse."
      tabIndex={0}
    >
      <div className="lms-testimonial-track">
        {[0, 1, 2].map((copy) => (
          <div
            key={copy}
            className={`lms-testimonial-grid lms-testimonial-set${copy === 1 ? "" : " is-clone"}`}
            aria-hidden={copy === 1 ? undefined : "true"}
          >
            {testimonials.map((testimonial, index) => (
              <article
                key={`${copy}-${testimonial.key}`}
                className={`lms-testimonial-card${index === 1 ? " is-featured" : ""}`}
              >
                <div className="lms-testimonial-proof">
                  <Image
                    src={proofImages[index % proofImages.length]!}
                    alt="Listing results"
                    fill
                    sizes="(min-width: 1024px) 310px, (min-width: 640px) 44vw, 70vw"
                  />
                </div>
                <span className="lms-testimonial-quote" aria-hidden="true">
                  “
                </span>
                <blockquote>{testimonial.quote}</blockquote>
                <footer>
                  {testimonial.photoUrl ? (
                    <Image
                      className="lms-testimonial-avatar-image"
                      src={testimonial.photoUrl}
                      alt=""
                      width={38}
                      height={38}
                      unoptimized
                    />
                  ) : (
                    <span className="lms-testimonial-avatar">
                      {testimonial.initials}
                    </span>
                  )}
                  <div>
                    <strong>{testimonial.name}</strong>
                    <small>{testimonial.meta}</small>
                  </div>
                </footer>
              </article>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
