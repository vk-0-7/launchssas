"use client";

import { ArrowRight, Globe, SquarePlay } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { detailsError, type LaunchDetails } from "~/lib/launch";
import { LaunchDetailsFields } from "./LaunchDetailsFields";
import { LaunchMedia } from "./LaunchMedia";
import { LaunchShell } from "./LaunchShell";
import "~/styles/launch-form.css";

export function EditLaunchForm({
  launch,
}: {
  launch: {
    id: string;
    name: string;
    tagline: string;
    website: string;
    logo: string;
    gallery: string[];
    details: LaunchDetails;
  };
}) {
  const [values, setValues] = useState({
    name: launch.name,
    tagline: launch.tagline,
  });
  const [details, setDetails] = useState<LaunchDetails>(launch.details);
  const [logo, setLogo] = useState<string[]>([launch.logo]);
  const [gallery, setGallery] = useState<string[]>(launch.gallery);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const { name, tagline } = values;

  function change(patch: Partial<LaunchDetails>) {
    setDetails((previous) => ({ ...previous, ...patch }));
    setError("");
  }
  function bind(field: keyof typeof values | "description" | "video") {
    const isDetail = field === "description" || field === "video";
    return {
      value: isDetail ? details[field] : values[field],
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => {
        if (isDetail) return change({ [field]: e.target.value });
        setValues({ ...values, [field]: e.target.value });
        setError("");
      },
    };
  }

  async function save() {
    if (busy || saving) return;
    if (!name.trim() || !tagline.trim() || !logo.length)
      return setError("Add a name, tagline and logo.");
    const problem = detailsError(details);
    if (problem) return setError(problem);
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/products/${launch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          tagline,
          details,
          logo: logo[0],
          gallery,
        }),
      });
      const result = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !result.url)
        throw new Error(result.error ?? "Couldn’t save your changes.");
      window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save your changes.");
      setSaving(false);
    }
  }

  const media = { busy, setBusy, error: setError };
  return (
    <LaunchShell className="lf-page">
      <form
        className="lf"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="lf-title">
          <h1>Edit {launch.name}</h1>
          <p>Changes show on your product page and the homepage right away.</p>
        </div>
        <section className="lf-fields">
          <label>
            Product Name <i>*</i>
            <input required maxLength={100} {...bind("name")} />
          </label>
          <label>
            Tagline <i>*</i>
            <input required maxLength={80} {...bind("tagline")} />
            <small>{tagline.length}/80</small>
          </label>
          <div>
            <label htmlFor="edit-description">Description</label>
            <div className="lf-editor">
              <textarea
                id="edit-description"
                maxLength={2000}
                placeholder="What does it do? Who is it for? Why did you build it?"
                {...bind("description")}
              />
              <small>{details.description.length}/2000</small>
            </div>
          </div>
          <label>
            Website URL
            <span>
              <Globe />
              <input value={launch.website} readOnly disabled />
            </span>
            <small>
              The website can’t change after launch. Launch it separately if
              it’s a different product.
            </small>
          </label>
        </section>
        <div className="lf-heading purple">
          <h2>Media</h2>
          <p>Logo required · screenshots optional · drop, paste or click.</p>
        </div>
        <section className="lf-fields">
          <div>
            Product Logo <i>*</i>
            <LaunchMedia {...media} logo images={logo} change={setLogo} />
          </div>
          <div>
            Screenshots / Gallery
            <LaunchMedia {...media} images={gallery} change={setGallery} />
          </div>
          <label>
            Video URL
            <span>
              <SquarePlay />
              <input
                inputMode="url"
                placeholder="https://youtube.com/watch?v=… or Loom link"
                {...bind("video")}
              />
            </span>
          </label>
        </section>
        <div className="lf-heading gray">
          <h2>More details</h2>
        </div>
        <LaunchDetailsFields details={details} change={change} />
        <div className="lf-sticky">
          {error && <p role="alert">{error}</p>}
          <div>
            <strong>Editing {launch.name}</strong>
            <small>
              <Link href={`/products/${launch.id}`}>Cancel</Link>
            </small>
          </div>
          <button disabled={busy || saving}>
            {saving ? "Saving…" : busy ? "Processing…" : "Save changes"}
            <ArrowRight />
          </button>
        </div>
      </form>
    </LaunchShell>
  );
}
