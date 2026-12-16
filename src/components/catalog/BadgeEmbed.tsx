"use client";

import { useState } from "react";

/** Lets a maker preview and copy the badge for their own site. */
export function BadgeEmbed({
  name,
  productUrl,
  badgeUrl,
}: {
  name: string;
  productUrl: string;
  badgeUrl: string;
}) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [copied, setCopied] = useState(false);
  const src = `${badgeUrl}?theme=${theme}`;
  const href = `${productUrl}?ref=badge`;
  const code = `<a href="${href}" target="_blank" rel="noopener"><img src="${src}" alt="${name.replace(/[<>&"]/g, "")} on ListMySaaS" width="250" height="54" /></a>`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="product-tool" id="badge" aria-labelledby="badge-title">
      <h2 id="badge-title">Add the badge to your site</h2>
      <p>
        Show visitors you launched on ListMySaaS. The badge shows your live
        upvote count, and “Product of the Week” if you finish in the top 3.
      </p>
      <div className="badge-themes" role="radiogroup" aria-label="Badge style">
        {(["light", "dark"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            onClick={() => setTheme(value)}
          >
            {value === "light" ? "Light" : "Dark"}
          </button>
        ))}
      </div>
      <div className={"badge-preview " + theme}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the live SVG badge */}
        <img src={src} alt={`${name} on ListMySaaS`} width={250} height={54} />
      </div>
      <label className="badge-code">
        <span>Embed code</span>
        <textarea
          readOnly
          rows={3}
          value={code}
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      <button type="button" className="product-tool-button" onClick={copy}>
        {copied ? "Copied!" : "Copy code"}
      </button>
    </section>
  );
}
