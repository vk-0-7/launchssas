import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { headings, Markdown, readingMinutes, safeHref } from "./markdown";

const html = (source: string) =>
  renderToStaticMarkup(createElement(Markdown, { source }));

describe("Markdown", () => {
  it("renders blocks", () => {
    expect(
      html(
        "# Why\nSome *nice* text\nwith **bold** and `code`.\n\n- one\n- two\n\n1. first\n2. second\n\n> quoted\n\n```\nlet a = 1;\n```\n\n---\n\n### Small",
      ),
    ).toBe(
      '<h2 id="why">Why</h2><p>Some <em>nice</em> text with <strong>bold</strong> and <code>code</code>.</p><ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol><blockquote><p>quoted</p></blockquote><pre><code>let a = 1;</code></pre><hr/><h3 id="small">Small</h3>',
    );
  });

  it("links safely and never passes raw HTML through", () => {
    const out = html(
      "Visit [Notely](https://notely.app), [home](/top), [bad](javascript:alert(1)) <script>alert(1)</script> <img src=x onerror=alert(1)>",
    );
    expect(out).toContain(
      '<a href="https://notely.app/" target="_blank" rel="noopener noreferrer">Notely</a>',
    );
    expect(out).toContain('<a href="/top">home</a>');
    expect(out).not.toContain("javascript:");
    expect(out).toContain("bad");
    expect(out).not.toContain("<script");
    expect(out).toContain("&lt;script&gt;");
    expect(out).not.toContain("<img src=x");
  });

  it("renders images on their own line, only from web URLs", () => {
    expect(html("![A screenshot](https://x.dev/a.png)")).toBe(
      '<figure><img src="https://x.dev/a.png" alt="A screenshot" loading="lazy"/><figcaption>A screenshot</figcaption></figure>',
    );
    expect(html("![x](data:image/png;base64,AAA)")).toBe("");
  });

  it("lists headings and estimates reading time", () => {
    expect(
      headings("## One\ntext\n```\n## not a heading\n```\n# Two **b**"),
    ).toEqual([
      { id: "one", text: "One" },
      { id: "two-b", text: "Two b" },
    ]);
    expect(readingMinutes("word ".repeat(1150))).toBe(5);
    expect(readingMinutes("short")).toBe(1);
  });

  it("allows only web, mail and site links", () => {
    expect(safeHref("//evil.com")).toBeNull();
    expect(safeHref("data:text/html,hi")).toBeNull();
    expect(safeHref("mailto:hi@x.dev")).toBe("mailto:hi@x.dev");
    expect(safeHref("#faq")).toBe("#faq");
  });
});
