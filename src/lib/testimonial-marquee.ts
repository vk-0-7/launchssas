export function wrapTestimonialMarqueePosition(
  scrollLeft: number,
  loopStart: number,
  loopWidth: number,
) {
  if (loopWidth <= 0) return scrollLeft;

  return (
    loopStart +
    ((((scrollLeft - loopStart) % loopWidth) + loopWidth) % loopWidth)
  );
}
