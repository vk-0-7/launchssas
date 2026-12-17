"use client";
import { useState, type FormEvent } from "react";
import {
  RiCheckboxCircleFill,
  RiCloseCircleFill,
  RiErrorWarningFill,
  RiImageLine,
} from "react-icons/ri";
import type { Check, MetaReport, RobotsReport } from "~/server/seo-tools";

type Mode = "meta" | "og" | "robots";

function Checks({ checks }: { checks: Check[] }) {
  const Icon = {
    pass: RiCheckboxCircleFill,
    warn: RiErrorWarningFill,
    fail: RiCloseCircleFill,
  };
  const counts = { pass: 0, warn: 0, fail: 0 };
  for (const check of checks) counts[check.status]++;
  return (
    <section className="tool-checks" aria-label="Results">
      <p className="tool-score">
        <b data-status="pass">{counts.pass} passed</b>
        <b data-status="warn">{counts.warn} to improve</b>
        <b data-status="fail">{counts.fail} failed</b>
      </p>
      <ul>
        {checks.map((check) => {
          const StatusIcon = Icon[check.status];
          return (
            <li key={check.label} data-status={check.status}>
              <StatusIcon aria-label={check.status} />
              <div>
                <strong>{check.label}</strong>
                <span>{check.detail}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

function PreviewImage({ src }: { src: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken)
    return (
      <div className="share-image share-image-empty">
        <RiImageLine aria-hidden="true" />
        <span>{src ? "Image could not load" : "No og:image"}</span>
      </div>
    );
  return (
    // External, unknown-size image: a plain <img> on purpose.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="share-image"
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}

function SharePreviews({ report }: { report: MetaReport }) {
  const title = report.og.title || report.title;
  const description = report.og.description || report.description;
  const image = report.og.image || report.twitter.image;
  const site = host(report.url);
  const large = report.twitter.card === "summary_large_image";
  return (
    <section className="share-previews" aria-label="Link previews">
      <figure>
        <figcaption>X (Twitter)</figcaption>
        <div className={`share-card share-x${large ? "" : "share-x-small"}`}>
          <PreviewImage src={report.twitter.image || image} />
          <div>
            <small>{site}</small>
            <strong>{report.twitter.title || title}</strong>
          </div>
        </div>
      </figure>
      <figure>
        <figcaption>LinkedIn</figcaption>
        <div className="share-card share-linkedin">
          <PreviewImage src={image} />
          <div>
            <strong>{title}</strong>
            <small>{site}</small>
          </div>
        </div>
      </figure>
      <figure>
        <figcaption>Facebook</figcaption>
        <div className="share-card share-facebook">
          <PreviewImage src={image} />
          <div>
            <small>{site.toUpperCase()}</small>
            <strong>{title}</strong>
            <span>{description}</span>
          </div>
        </div>
      </figure>
      <figure>
        <figcaption>Slack</figcaption>
        <div className="share-card share-slack">
          <div>
            <small>{report.og.siteName || site}</small>
            <strong>{title}</strong>
            <span>{description}</span>
          </div>
          <PreviewImage src={image} />
        </div>
      </figure>
    </section>
  );
}

function MetaDetails({ report }: { report: MetaReport }) {
  const rows: [string, string][] = [
    ["Title", report.title],
    ["Description", report.description],
    ["Canonical", report.canonical],
    ["H1", report.headings.h1.join(" · ")],
    ["H2 headings", String(report.headings.h2)],
    ["og:title", report.og.title],
    ["og:description", report.og.description],
    ["og:image", report.og.image],
    ["twitter:card", report.twitter.card],
  ];
  return (
    <section className="tool-details" aria-label="Tags found">
      <h2>Tags found on {host(report.url)}</h2>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || <em>Not set</em>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function RobotsDetails({ report }: { report: RobotsReport }) {
  return (
    <section className="tool-details" aria-label="Files found">
      <h2>Sitemaps</h2>
      <ul className="tool-sitemaps">
        {report.sitemaps.map((item) => (
          <li key={item.url}>
            <span>{item.url}</span>
            <b>
              {!item.found
                ? "Not found"
                : item.indexes
                  ? `${item.indexes} child sitemaps`
                  : `${item.urls} URLs`}
            </b>
          </li>
        ))}
      </ul>
      {report.robotsFound ? (
        <>
          <h2>robots.txt</h2>
          <pre>{report.robotsTxt}</pre>
        </>
      ) : null}
    </section>
  );
}

export function UrlChecker({ mode }: { mode: Mode }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<MetaReport | RobotsReport | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setReport(null);
    try {
      const res = await fetch("/api/tools/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: mode === "robots" ? "robots" : "meta",
          url,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as
        | MetaReport
        | RobotsReport
        | { error?: string };
      if (!res.ok || "error" in data)
        setError(
          ("error" in data ? data.error : undefined) ??
            "That page could not be checked.",
        );
      else setReport(data as MetaReport | RobotsReport);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tool-app">
      <form className="tool-form" onSubmit={submit}>
        <label htmlFor="tool-url" className="sr-only">
          Website URL
        </label>
        <input
          id="tool-url"
          type="text"
          inputMode="url"
          autoComplete="url"
          placeholder={
            mode === "robots" ? "yourdomain.com" : "yourdomain.com/page"
          }
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          required
        />
        <button type="submit" disabled={busy || !url.trim()}>
          {busy ? "Checking…" : "Check"}
        </button>
      </form>
      {error ? (
        <p className="tool-error" role="alert">
          {error}
        </p>
      ) : null}
      <div aria-live="polite">
        {report && "origin" in report ? (
          <>
            <Checks checks={report.checks} />
            <RobotsDetails report={report} />
          </>
        ) : report ? (
          mode === "og" ? (
            <>
              <SharePreviews report={report} />
              <Checks
                checks={report.checks.filter((check) =>
                  [
                    "Open Graph",
                    "Twitter / X card",
                    "Title",
                    "Meta description",
                  ].includes(check.label),
                )}
              />
            </>
          ) : (
            <>
              <Checks checks={report.checks} />
              <MetaDetails report={report} />
            </>
          )
        ) : null}
      </div>
    </div>
  );
}
