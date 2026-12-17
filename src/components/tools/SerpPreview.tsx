"use client";
import { useState } from "react";

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;

function cut(text: string, max: number) {
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
}

function crumbs(url: string) {
  try {
    const parsed = new URL(/^https?:\/\//.test(url) ? url : `https://${url}`);
    const parts = parsed.pathname.split("/").filter(Boolean);
    return {
      site: parsed.hostname.replace(/^www\./, ""),
      trail: [parsed.origin, ...parts].join(" › "),
    };
  } catch {
    return { site: url || "example.com", trail: url || "https://example.com" };
  }
}

function Counter({ value, max }: { value: string; max: number }) {
  return (
    <small className="tool-counter" data-over={value.length > max || undefined}>
      {value.length} / {max}
    </small>
  );
}

export function SerpPreview() {
  const [url, setUrl] = useState("yourproduct.com/pricing");
  const [title, setTitle] = useState(
    "Pricing: simple plans for every team | YourProduct",
  );
  const [description, setDescription] = useState(
    "Start free, then pay per seat as your team grows. Every plan includes unlimited projects, integrations and email support. Cancel any time.",
  );
  const { site, trail } = crumbs(url);
  const result = (
    <>
      <div className="serp-site">
        <span className="serp-favicon" aria-hidden="true">
          {site.charAt(0).toUpperCase()}
        </span>
        <div>
          <b>{site}</b>
          <small>{trail}</small>
        </div>
      </div>
      <strong className="serp-title">
        {cut(title || "Page title", TITLE_MAX)}
      </strong>
      <p className="serp-description">
        {cut(
          description || "Your meta description shows here.",
          DESCRIPTION_MAX,
        )}
      </p>
    </>
  );
  return (
    <div className="tool-app">
      <div className="tool-fields">
        <label>
          <span>URL</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label>
          <span>
            Title <Counter value={title} max={TITLE_MAX} />
          </span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          <span>
            Meta description{" "}
            <Counter value={description} max={DESCRIPTION_MAX} />
          </span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
      </div>
      <section className="serp-previews" aria-label="Preview">
        <figure>
          <figcaption>Desktop</figcaption>
          <div className="serp-result">{result}</div>
        </figure>
        <figure>
          <figcaption>Mobile</figcaption>
          <div className="serp-result serp-mobile">{result}</div>
        </figure>
      </section>
    </div>
  );
}
