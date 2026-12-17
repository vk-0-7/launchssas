import { load } from "cheerio";
import { readPublicResource } from "./product-resource";

export type CheckStatus = "pass" | "warn" | "fail";
export type Check = { label: string; status: CheckStatus; detail: string };

export type MetaReport = {
  url: string;
  title: string;
  description: string;
  canonical: string;
  lang: string;
  robots: string;
  favicon: string;
  og: {
    title: string;
    description: string;
    image: string;
    url: string;
    type: string;
    siteName: string;
  };
  twitter: { card: string; title: string; description: string; image: string };
  headings: { h1: string[]; h2: number };
  structuredData: string[];
  checks: Check[];
};

export type RobotsReport = {
  origin: string;
  robotsFound: boolean;
  robotsTxt: string;
  sitemaps: { url: string; found: boolean; urls: number; indexes: number }[];
  checks: Check[];
};

export const TITLE_RANGE = [30, 60] as const;
export const DESCRIPTION_RANGE = [70, 160] as const;

const clean = (value: string | undefined) =>
  (value ?? "").replace(/\s+/g, " ").trim();

function absolute(value: string, base: string) {
  if (!value) return "";
  try {
    const url = new URL(value, base);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function lengthCheck(
  label: string,
  value: string,
  [min, max]: readonly [number, number],
): Check {
  if (!value)
    return {
      label,
      status: "fail",
      detail: `No ${label.toLowerCase()} found.`,
    };
  const n = value.length;
  if (n < min)
    return {
      label,
      status: "warn",
      detail: `${n} characters. Aim for ${min}–${max} so search results show a full line.`,
    };
  if (n > max)
    return {
      label,
      status: "warn",
      detail: `${n} characters. Google usually cuts it off after about ${max}.`,
    };
  return { label, status: "pass", detail: `${n} characters, a good length.` };
}

/** Reads the SEO and social tags out of a page's HTML. Pure, for tests. */
export function analyzeHtml(html: string, pageUrl: string): MetaReport {
  const $ = load(html);
  const meta = (selector: string) => clean($(selector).first().attr("content"));
  const name = (key: string) =>
    meta(`meta[name="${key}" i]`) || meta(`meta[property="${key}" i]`);
  const prop = (key: string) =>
    meta(`meta[property="${key}" i]`) || meta(`meta[name="${key}" i]`);

  const title = clean(
    $("head title").first().text() || $("title").first().text(),
  );
  const description = name("description");
  const canonical = absolute(
    clean($('link[rel="canonical" i]').first().attr("href")),
    pageUrl,
  );
  const robots = name("robots");
  const iconHref = $("link[rel]")
    .toArray()
    .map((el) => $(el))
    .find((node) =>
      (node.attr("rel") ?? "").toLowerCase().split(/\s+/).includes("icon"),
    )
    ?.attr("href");
  const favicon = absolute(clean(iconHref), pageUrl);
  const og = {
    title: prop("og:title"),
    description: prop("og:description"),
    image: absolute(prop("og:image") || prop("og:image:url"), pageUrl),
    url: prop("og:url"),
    type: prop("og:type"),
    siteName: prop("og:site_name"),
  };
  const twitter = {
    card: name("twitter:card"),
    title: name("twitter:title"),
    description: name("twitter:description"),
    image: absolute(
      name("twitter:image") || name("twitter:image:src"),
      pageUrl,
    ),
  };
  const h1 = $("h1")
    .toArray()
    .map((el) => clean($(el).text()))
    .filter(Boolean);
  const structuredData = [
    ...new Set(
      $('script[type="application/ld+json" i]')
        .toArray()
        .flatMap((el) => {
          try {
            const data = JSON.parse($(el).text()) as unknown;
            const items = Array.isArray(data)
              ? data
              : ((data as { "@graph"?: unknown[] })["@graph"] ?? [data]);
            return (items as { "@type"?: string | string[] }[]).flatMap(
              (item) => item?.["@type"] ?? [],
            );
          } catch {
            return ["Invalid JSON-LD"];
          }
        }),
    ),
  ];
  const lang = clean($("html").attr("lang"));
  const viewport = name("viewport");

  const checks: Check[] = [
    lengthCheck("Title", title, TITLE_RANGE),
    lengthCheck("Meta description", description, DESCRIPTION_RANGE),
    h1.length === 1
      ? { label: "H1 heading", status: "pass", detail: `One H1: “${h1[0]}”.` }
      : h1.length
        ? {
            label: "H1 heading",
            status: "warn",
            detail: `${h1.length} H1 headings. Use one that names the page’s topic.`,
          }
        : {
            label: "H1 heading",
            status: "fail",
            detail: "No H1 heading found.",
          },
    canonical
      ? { label: "Canonical URL", status: "pass", detail: canonical }
      : {
          label: "Canonical URL",
          status: "warn",
          detail:
            "No canonical link. Add one so copies of the page don’t compete.",
        },
    /noindex/i.test(robots)
      ? {
          label: "Indexing",
          status: "fail",
          detail: `The robots meta tag says “${robots}”, so search engines will drop this page.`,
        }
      : {
          label: "Indexing",
          status: "pass",
          detail: robots
            ? `Robots meta tag: “${robots}”.`
            : "No robots meta tag blocks indexing.",
        },
    og.title && og.description && og.image
      ? {
          label: "Open Graph",
          status: "pass",
          detail: "Title, description and image are set.",
        }
      : {
          label: "Open Graph",
          status: og.title || og.image ? "warn" : "fail",
          detail: `Missing ${[!og.title && "og:title", !og.description && "og:description", !og.image && "og:image"].filter(Boolean).join(", ")}. Shared links will look plain.`,
        },
    twitter.card
      ? {
          label: "Twitter / X card",
          status: "pass",
          detail: `Card type “${twitter.card}”.`,
        }
      : {
          label: "Twitter / X card",
          status: "warn",
          detail:
            "No twitter:card tag. X falls back to Open Graph, with a small card.",
        },
    lang
      ? { label: "Language", status: "pass", detail: `<html lang="${lang}">` }
      : {
          label: "Language",
          status: "warn",
          detail: "No lang attribute on <html>.",
        },
    viewport
      ? { label: "Mobile viewport", status: "pass", detail: viewport }
      : {
          label: "Mobile viewport",
          status: "fail",
          detail: "No viewport meta tag, so phones show the desktop layout.",
        },
    favicon
      ? { label: "Favicon", status: "pass", detail: favicon }
      : {
          label: "Favicon",
          status: "warn",
          detail: "No icon link. Browsers will try /favicon.ico.",
        },
    structuredData.length
      ? {
          label: "Structured data",
          status: structuredData.includes("Invalid JSON-LD") ? "warn" : "pass",
          detail: structuredData.join(", "),
        }
      : {
          label: "Structured data",
          status: "warn",
          detail: "No JSON-LD. Schema.org data can earn rich results.",
        },
    pageUrl.startsWith("https:")
      ? {
          label: "HTTPS",
          status: "pass",
          detail: "The page is served over HTTPS.",
        }
      : {
          label: "HTTPS",
          status: "fail",
          detail: "The page is not served over HTTPS.",
        },
  ];

  return {
    url: pageUrl,
    title,
    description,
    canonical,
    lang,
    robots,
    favicon,
    og,
    twitter,
    headings: { h1, h2: $("h2").length },
    structuredData,
    checks,
  };
}

/** The Sitemap lines and whether `*` (or every agent) is shut out of `/`. */
export function parseRobots(text: string) {
  const sitemaps: string[] = [];
  let agents: string[] = [];
  let inRules = false;
  let blocksAll = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const match = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!match) continue;
    const key = match[1]!.toLowerCase();
    const value = match[2]!.trim();
    if (key === "sitemap") {
      if (value) sitemaps.push(value);
    } else if (key === "user-agent") {
      if (inRules) agents = [];
      inRules = false;
      agents.push(value.toLowerCase());
    } else if (key === "disallow" || key === "allow") {
      inRules = true;
      if (key === "disallow" && value === "/" && agents.includes("*"))
        blocksAll = true;
    }
  }
  return { sitemaps: [...new Set(sitemaps)], blocksAll };
}

/** Counts a sitemap's page URLs, or its child sitemaps for an index. */
export function countSitemap(xml: string) {
  return {
    urls: (xml.match(/<url[\s>]/gi) ?? []).length,
    indexes: (xml.match(/<sitemap[\s>]/gi) ?? []).length,
  };
}

/** Accepts "example.com" as well as full URLs. */
export function normalizeUrl(input: string) {
  const value = input.trim();
  if (!value || value.length > 2000) throw new Error("Enter a website URL.");
  let url: URL;
  try {
    url = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`,
    );
  } catch {
    throw new Error("Enter a public website URL, like example.com.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !url.hostname.includes(".")
  )
    throw new Error("Enter a public website URL, like example.com.");
  return url;
}

function friendly(error: unknown): Error {
  const message = error instanceof Error ? error.message : "";
  if (/public/i.test(message)) return new Error(message);
  if (/too large/i.test(message))
    return new Error("That page is too large to check.");
  if (/redirect/i.test(message)) return new Error(message);
  if (/ENOTFOUND|EAI_AGAIN/.test(message))
    return new Error("That domain could not be found.");
  if (/abort|timeout/i.test(message))
    return new Error("The website took too long to answer.");
  return new Error("That page could not be read. Check the URL and try again.");
}

export async function checkMetaTags(input: string) {
  const url = normalizeUrl(input);
  const page = await readPublicResource(url.href, {
    accept: "text/html,application/xhtml+xml",
    maxBytes: 3_000_000,
    timeoutMs: 12_000,
  }).catch((error: unknown) => {
    throw friendly(error);
  });
  if (!/html/i.test(page.contentType))
    throw new Error("That URL is not an HTML page.");
  return analyzeHtml(page.bytes.toString("utf8"), page.url);
}

async function readText(url: string, accept: string) {
  try {
    const res = await readPublicResource(url, {
      accept,
      maxBytes: 5_000_000,
      timeoutMs: 10_000,
    });
    return res.bytes.toString("utf8");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/public|ENOTFOUND|EAI_AGAIN/.test(message)) throw friendly(error);
    return null;
  }
}

export async function checkRobots(input: string): Promise<RobotsReport> {
  const origin = normalizeUrl(input).origin;
  const robotsTxt = await readText(`${origin}/robots.txt`, "text/plain");
  const robotsFound = robotsTxt !== null && !/<html/i.test(robotsTxt);
  const parsed = parseRobots(robotsFound ? robotsTxt : "");
  const candidates = (
    parsed.sitemaps.length ? parsed.sitemaps : [`${origin}/sitemap.xml`]
  ).slice(0, 3);
  const sitemaps = await Promise.all(
    candidates.map(async (sitemap) => {
      const url = absolute(sitemap, origin);
      const xml = url
        ? await readText(url, "application/xml,text/xml").catch(() => null)
        : null;
      const found = !!xml && /<(urlset|sitemapindex)[\s>]/i.test(xml);
      return {
        url: url || sitemap,
        found,
        ...(found ? countSitemap(xml) : { urls: 0, indexes: 0 }),
      };
    }),
  );
  const listed = parsed.sitemaps.length > 0;
  const working = sitemaps.filter((item) => item.found);
  const checks: Check[] = [
    robotsFound
      ? {
          label: "robots.txt",
          status: "pass",
          detail: `Found at ${origin}/robots.txt.`,
        }
      : {
          label: "robots.txt",
          status: "warn",
          detail:
            "No robots.txt. Crawlers will index everything, but you can’t point them to your sitemap.",
        },
    parsed.blocksAll
      ? {
          label: "Crawling",
          status: "fail",
          detail:
            "“Disallow: /” for every user agent blocks search engines from the whole site.",
        }
      : {
          label: "Crawling",
          status: "pass",
          detail: "Search engines may crawl the site.",
        },
    listed
      ? {
          label: "Sitemap in robots.txt",
          status: "pass",
          detail: `${parsed.sitemaps.length} sitemap line${parsed.sitemaps.length === 1 ? "" : "s"}.`,
        }
      : {
          label: "Sitemap in robots.txt",
          status: "warn",
          detail: "Add a “Sitemap:” line so crawlers find your sitemap.",
        },
    working.length
      ? {
          label: "Sitemap",
          status: "pass",
          detail: working
            .map((item) =>
              item.indexes
                ? `${item.indexes} child sitemaps`
                : `${item.urls} URLs`,
            )
            .join(", "),
        }
      : {
          label: "Sitemap",
          status: "fail",
          detail: `No readable sitemap at ${candidates.join(", ")}.`,
        },
  ];
  return {
    origin,
    robotsFound,
    robotsTxt: robotsFound ? robotsTxt.slice(0, 5000) : "",
    sitemaps,
    checks,
  };
}
