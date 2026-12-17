import { describe, expect, it } from "vitest";
import {
  analyzeHtml,
  countSitemap,
  normalizeUrl,
  parseRobots,
} from "./seo-tools";

const status = (report: ReturnType<typeof analyzeHtml>, label: string) =>
  report.checks.find((check) => check.label === label)?.status;

describe("analyzeHtml", () => {
  it("reads a well-tagged page", () => {
    const report = analyzeHtml(
      `<!doctype html><html lang="en"><head>
        <title>Notely: fast notes for busy product teams everywhere</title>
        <meta name="description" content="Notely keeps your team's notes, docs and decisions in one fast place, with search that finds anything in a second.">
        <meta name="viewport" content="width=device-width">
        <link rel="canonical" href="/">
        <link rel="icon" href="/icon.png">
        <meta property="og:title" content="Notely">
        <meta property="og:description" content="Fast notes">
        <meta property="og:image" content="/og.png">
        <meta name="twitter:card" content="summary_large_image">
        <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization"},{"@type":"WebSite"}]}</script>
      </head><body><h1>Notely</h1><h2>A</h2><h2>B</h2></body></html>`,
      "https://notely.app/home",
    );
    expect(report.canonical).toBe("https://notely.app/");
    expect(report.og.image).toBe("https://notely.app/og.png");
    expect(report.favicon).toBe("https://notely.app/icon.png");
    expect(report.structuredData).toEqual(["Organization", "WebSite"]);
    expect(report.headings).toEqual({ h1: ["Notely"], h2: 2 });
    expect(report.checks.every((check) => check.status === "pass")).toBe(true);
  });

  it("flags missing and blocking tags", () => {
    const report = analyzeHtml(
      `<html><head><title>Hi</title><meta name="robots" content="noindex,nofollow"></head><body><h1>a</h1><h1>b</h1></body></html>`,
      "http://example.com",
    );
    expect(status(report, "Title")).toBe("warn");
    expect(status(report, "Meta description")).toBe("fail");
    expect(status(report, "H1 heading")).toBe("warn");
    expect(status(report, "Indexing")).toBe("fail");
    expect(status(report, "Open Graph")).toBe("fail");
    expect(status(report, "Mobile viewport")).toBe("fail");
    expect(status(report, "HTTPS")).toBe("fail");
  });

  it("ignores script URLs and reports broken JSON-LD", () => {
    const report = analyzeHtml(
      `<head><meta property="og:image" content="javascript:alert(1)"><script type="application/ld+json">{oops</script></head>`,
      "https://x.dev",
    );
    expect(report.og.image).toBe("");
    expect(status(report, "Structured data")).toBe("warn");
  });
});

describe("parseRobots", () => {
  it("collects sitemaps and spots a site-wide block", () => {
    expect(
      parseRobots(
        "User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin # private\nSitemap: https://a.com/sitemap.xml\nsitemap: https://a.com/sitemap.xml",
      ),
    ).toEqual({ sitemaps: ["https://a.com/sitemap.xml"], blocksAll: false });
    expect(parseRobots("User-agent: *\nDisallow: /").blocksAll).toBe(true);
    expect(
      parseRobots("User-agent: bot\nUser-agent: *\nDisallow: /").blocksAll,
    ).toBe(true);
  });
});

describe("countSitemap", () => {
  it("counts URLs and child sitemaps", () => {
    expect(
      countSitemap(
        "<urlset><url><loc>a</loc></url><url><loc>b</loc></url></urlset>",
      ),
    ).toEqual({ urls: 2, indexes: 0 });
    expect(
      countSitemap(
        "<sitemapindex><sitemap><loc>a</loc></sitemap></sitemapindex>",
      ),
    ).toEqual({ urls: 0, indexes: 1 });
  });
});

describe("normalizeUrl", () => {
  it("adds https to bare domains and refuses other schemes", () => {
    expect(normalizeUrl(" notely.app/pricing ").href).toBe(
      "https://notely.app/pricing",
    );
    expect(() => normalizeUrl("ftp://notely.app")).toThrow();
    expect(() => normalizeUrl("localhost")).toThrow();
    expect(() => normalizeUrl("")).toThrow();
  });
});
