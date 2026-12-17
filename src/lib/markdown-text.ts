/** Text helpers for blog Markdown, with no JSX so servers can use them. */

/** Only web, mail and site-relative links; anything else is dropped. */
export function safeHref(raw: string) {
  const value = raw.trim();
  if (/^\/(?!\/)/.test(value) || /^#[\w-]*$/.test(value)) return value;
  try {
    const url = new URL(value);
    return ["http:", "https:", "mailto:"].includes(url.protocol)
      ? url.href
      : null;
  } catch {
    return null;
  }
}

/** Heading text to an anchor id: "Why it works" -> "why-it-works". */
export const anchor = (text: string) =>
  text
    .toLowerCase()
    .replace(/[*_`[\]()]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

/** Plain words, for reading time and excerpts. */
export function plainText(source: string) {
  return source
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const readingMinutes = (source: string) =>
  Math.max(1, Math.round(plainText(source).split(" ").length / 230));

/** The ## headings, for a table of contents. */
export function headings(source: string) {
  return [
    ...source
      .replace(/```[\s\S]*?```/g, "")
      .matchAll(/^#{1,2}\s+(.+?)\s*#*$/gm),
  ].map((m) => ({
    id: anchor(m[1]!),
    text: m[1]!.replace(/[*_`]/g, ""),
  }));
}
