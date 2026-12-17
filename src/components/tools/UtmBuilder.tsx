"use client";
import { useState } from "react";
import { RiCheckLine, RiFileCopyLine } from "react-icons/ri";

const PRESETS = [
  ["X", "x", "social"],
  ["Reddit", "reddit", "social"],
  ["LinkedIn", "linkedin", "social"],
  ["Newsletter", "newsletter", "email"],
  ["GetLaunched", "getlaunched", "referral"],
  ["Directory", "directory", "referral"],
] as const;

const FIELDS = [
  ["utm_source", "Source", "reddit, x, newsletter", true],
  ["utm_medium", "Medium", "social, email, referral", true],
  ["utm_campaign", "Campaign", "launch-week", false],
  ["utm_term", "Term", "optional keyword", false],
  ["utm_content", "Content", "optional: which post or button", false],
] as const;

type Key = (typeof FIELDS)[number][0];

/** Lowercase, hyphenated values keep reports from splitting "X" and "x". */
const tidy = (value: string) => value.trim().toLowerCase().replace(/\s+/g, "-");

export function buildUtmUrl(
  base: string,
  params: Partial<Record<Key, string>>,
) {
  const url = new URL(
    /^https?:\/\//i.test(base.trim()) ? base.trim() : `https://${base.trim()}`,
  );
  for (const [key, value] of Object.entries(params)) {
    if (value?.trim()) url.searchParams.set(key, tidy(value));
  }
  return url.href;
}

export function UtmBuilder() {
  const [base, setBase] = useState("");
  const [params, setParams] = useState<Partial<Record<Key, string>>>({
    utm_campaign: "launch-week",
  });
  const [copied, setCopied] = useState(false);
  let link = "";
  try {
    if (base.trim() && params.utm_source?.trim() && params.utm_medium?.trim())
      link = buildUtmUrl(base, params);
  } catch {
    link = "";
  }
  const set = (key: Key, value: string) => {
    setCopied(false);
    setParams((current) => ({ ...current, [key]: value }));
  };
  async function copy() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  }
  return (
    <div className="tool-app">
      <div className="tool-fields">
        <label>
          <span>Website URL</span>
          <input
            inputMode="url"
            placeholder="yourproduct.com"
            value={base}
            onChange={(e) => {
              setCopied(false);
              setBase(e.target.value);
            }}
          />
        </label>
        <div className="utm-presets" role="group" aria-label="Quick fill">
          {PRESETS.map(([label, source, medium]) => (
            <button
              key={label}
              type="button"
              aria-pressed={params.utm_source === source}
              onClick={() => {
                setCopied(false);
                setParams((current) => ({
                  ...current,
                  utm_source: source,
                  utm_medium: medium,
                }));
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="utm-grid">
          {FIELDS.map(([key, label, placeholder, required]) => (
            <label key={key}>
              <span>
                {label} <code>{key}</code>
                {required ? <em> required</em> : null}
              </span>
              <input
                placeholder={placeholder}
                value={params[key] ?? ""}
                onChange={(e) => set(key, e.target.value)}
              />
            </label>
          ))}
        </div>
      </div>
      <section className="utm-result" aria-live="polite">
        {link ? (
          <>
            <code>{link}</code>
            <button type="button" onClick={() => void copy()}>
              {copied ? (
                <RiCheckLine aria-hidden="true" />
              ) : (
                <RiFileCopyLine aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy link"}
            </button>
          </>
        ) : (
          <p>Enter a URL, a source and a medium to build your link.</p>
        )}
      </section>
    </div>
  );
}
