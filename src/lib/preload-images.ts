const imagePreloadCache = new Map<string, Promise<void>>();

export function preloadImage(src: string | null | undefined): Promise<void> {
  if (!src || typeof window === "undefined") return Promise.resolve();

  const cached = imagePreloadCache.get(src);
  if (cached) return cached;

  const pending = new Promise<void>((resolve) => {
    const image = new window.Image();
    image.decoding = "async";
    image.onload = () => {
      if (typeof image.decode !== "function") {
        resolve();
        return;
      }
      void image.decode().catch(() => undefined).finally(resolve);
    };
    image.onerror = () => resolve();
    image.src = src;
  });

  imagePreloadCache.set(src, pending);
  return pending;
}

export function preloadImages(sources: Array<string | null | undefined>): Promise<void[]> {
  return Promise.all(sources.map(preloadImage));
}
