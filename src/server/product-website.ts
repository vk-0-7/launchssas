import { load } from "cheerio";
import { readPublicResource } from "./product-resource";
export { isPublicAddress } from "./product-resource";

export function websiteMediaCandidates(html: string, website: string) {
  const $ = load(html);
  const resolve = (value?: string) => {
    try {
      const url = new URL(value?.trim() ?? "", website);
      if (
        !value ||
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password
      )
        return null;
      return url.href;
    } catch {
      return null;
    }
  };
  const icons = $("link[rel]")
    .toArray()
    .flatMap((el) => {
      const node = $(el);
      const rel = (node.attr("rel") ?? "").toLowerCase().split(/\s+/);
      if (!rel.includes("icon") && !rel.includes("apple-touch-icon")) return [];
      const href = resolve(node.attr("href"));
      const size = Number(/^(\d+)/.exec(node.attr("sizes") ?? "")?.[1] ?? 0);
      return href
        ? [{ href, score: size + (rel.includes("apple-touch-icon") ? 256 : 0) }]
        : [];
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.href);
  const previews = $(
    'meta[property="og:image"], meta[property="og:image:url"], meta[property="og:image:secure_url"], meta[name="twitter:image"], meta[property="twitter:image"], meta[name="twitter:image:src"]',
  )
    .toArray()
    .map((el) => resolve($(el).attr("content")))
    .filter((url): url is string => !!url);
  return {
    icons: [
      ...new Set([...icons, new URL("/favicon.ico", website).href]),
    ].slice(0, 3),
    previews: [...new Set(previews)].slice(0, 3),
  };
}
export async function readProductWebsite(website: string) {
  const response = await readPublicResource(website, {
    accept: "text/html",
    maxBytes: 2_000_000,
    timeoutMs: 15000,
  });
  if (!response.contentType.toLowerCase().includes("text/html"))
    throw new Error(
      "This website could not be read. Enter the details manually.",
    );
  const url = new URL(response.url);
  const html = response.bytes.toString("utf8");
  const $ = load(html);
  const title =
    $('meta[property="og:title"]').attr("content") ?? $("title").text();
  const description =
    $('meta[name="description"]').attr("content") ??
    $('meta[property="og:description"]').attr("content");
  $("script,style,noscript,svg,iframe,nav,footer").remove();
  const body = ($("main").length ? $("main") : $("body"))
    .text()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16000);
  if (!body && !description)
    throw new Error(
      "The website has no readable product content. Enter the details manually.",
    );
  return {
    source: JSON.stringify({ url: url.href, title, description, body }),
    ...websiteMediaCandidates(html, url.href),
  };
}
