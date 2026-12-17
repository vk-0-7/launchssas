"use client";

import { useState } from "react";

/** Lets a maker preview and copy the badge for their own site. */
export function BadgeEmbed({
  productId,
  name,
  productUrl,
  badgeUrl,
  free,
  verified,
}: {
  productId: string;
  name: string;
  productUrl: string;
  badgeUrl: string;
  free: boolean;
  verified: boolean;
}) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [copied, setCopied] = useState(false);
  const [isVerified, setVerified] = useState(verified);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState("");

  async function verify() {
    if (checking) return;
    setChecking(true);
    setStatus("");
    try {
      const res = await fetch(`/api/products/${productId}/badge/verify`, {
        method: "POST",
      });
      const result = (await res.json().catch(() => ({}))) as {
        found?: boolean;
        error?: string;
      };
      if (!res.ok) throw new Error(result.error ?? "Couldn’t check your site.");
      setVerified(!!result.found);
      setStatus(
        result.found
          ? "Badge found. Your website link is now dofollow."
          : "We couldn’t find the badge on your homepage. Paste the embed code there (keep the link) and check again.",
      );
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Couldn’t check your site.");
    } finally {
      setChecking(false);
    }
  }
  const src = `${badgeUrl}?theme=${theme}`;
  const href = `${productUrl}?ref=badge`;
  const code = `<a href="${href}" target="_blank" rel="noopener"><img src="${src}" alt="${name.replace(/[<>&"]/g, "")} on GetLaunched" width="250" height="54" /></a>`;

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
        Show visitors you launched on GetLaunched. The badge shows your live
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
        <img src={src} alt={`${name} on GetLaunched`} width={250} height={54} />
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
      <div className="badge-actions">
        <button type="button" className="product-tool-button" onClick={copy}>
          {copied ? "Copied!" : "Copy code"}
        </button>
        {free && (
          <button
            type="button"
            className="product-tool-link"
            disabled={checking}
            onClick={() => void verify()}
          >
            {checking
              ? "Checking…"
              : isVerified
                ? "Check again"
                : "I’ve added it: verify"}
          </button>
        )}
      </div>
      <p className="badge-link-status" role="status">
        {status ||
          (!free
            ? "Paid launches always get a dofollow link to your website."
            : isVerified
              ? "Badge verified: your website link is dofollow. We check again every week; removing the badge makes it nofollow."
              : "Free launches link to your website with nofollow. Add the badge to your homepage and verify it to make the link dofollow.")}
      </p>
    </section>
  );
}
