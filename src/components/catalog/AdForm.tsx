"use client";
import { AdArtwork } from "./AdArtwork";
import { useState } from "react";
import { ArrowRight, Globe, Sparkles, Lock, Megaphone } from "lucide-react";
import { LaunchShell } from "./LaunchShell";
import { LaunchMedia } from "./LaunchMedia";
import { AD_PRICE_LABEL, type AdSlot } from "~/lib/ads";
import { websiteURL } from "~/lib/launch";
import "~/styles/launch-form.css";
import "~/styles/ads.css";
import { trackEvent } from "~/lib/analytics";
/** An ad being edited: what's saved now. */
export type EditableAd = {
  id: string;
  website: string;
  name: string;
  tagline: string;
  description: string;
  logo: string | null;
  previewImage: string | null;
  slot: AdSlot;
};

export function AdForm({
  initialSlot,
  preview = false,
  ad,
}: {
  initialSlot: AdSlot;
  preview?: boolean;
  /** Edit this paid ad instead of buying a new one. */
  ad?: EditableAd;
}) {
  const [values, setValues] = useState({
    website: ad?.website ?? "",
    name: ad?.name ?? "",
    tagline: ad?.tagline ?? "",
    description: ad?.description ?? "",
  });
  const [slot, setSlot] = useState(ad?.slot ?? initialSlot);
  const [logo, setLogo] = useState<string[]>(ad?.logo ? [ad.logo] : []);
  const [previewImages, setPreviewImages] = useState<string[]>(
    ad?.previewImage ? [ad.previewImage] : [],
  );
  const [mediaNotice, setMediaNotice] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  function field(name: keyof typeof values) {
    return {
      value: values[name],
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => setValues({ ...values, [name]: e.target.value }),
    };
  }
  async function fill() {
    const url = websiteURL.safeParse(values.website);
    if (!url.success) return setError("Enter a valid website URL.");
    if (preview)
      return window.location.assign(
        "/sign-in?returnTo=" +
          encodeURIComponent("/dashboard/ads/new?slot=" + slot),
      );
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/launch/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "Fill", website: url.data }),
      });
      const data = (await r.json()) as {
        name?: string;
        tagline?: string;
        description?: string;
        error?: string;
        logo?: string;
        previewImage?: string;
        mediaNotice?: string;
      };
      if (!r.ok) throw new Error(data.error);
      setValues((prev) => ({
        ...prev,
        website: url.data,
        name: data.name ?? prev.name,
        tagline: data.tagline ?? prev.tagline,
        description: data.description ?? prev.description,
      }));
      if (data.logo)
        setLogo((current) => (current.length ? current : [data.logo!]));
      if (data.previewImage)
        setPreviewImages((current) =>
          current.length ? current : [data.previewImage!],
        );
      setMediaNotice(data.mediaNotice ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not fill the ad.");
    } finally {
      setLoading(false);
    }
  }
  async function save() {
    setSending(true);
    setError("");
    try {
      const r = await fetch(`/api/ads/${ad!.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          slot,
          logo: logo[0],
          previewImage: previewImages[0],
        }),
      });
      const data = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(data.error ?? "Your ad couldn’t be saved.");
      window.location.assign("/dashboard/ads?saved=" + ad!.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      setSending(false);
    }
  }
  async function checkout(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ad) return save();
    if (preview)
      return window.location.assign(
        "/sign-in?returnTo=" +
          encodeURIComponent("/dashboard/ads/new?slot=" + slot),
      );
    setSending(true);
    setError("");
    try {
      const r = await fetch("/api/ads/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          slot,
          logo: logo[0],
          previewImage: previewImages[0],
          renewalConsent: consent,
        }),
      });
      if (r.status === 401) {
        window.location.assign(
          "/sign-in?returnTo=" +
            encodeURIComponent("/dashboard/ads/new?slot=" + slot),
        );
        return;
      }
      const data = (await r.json()) as { url?: string; error?: string };
      if (!r.ok || !data.url)
        throw new Error(data.error ?? "Checkout could not start.");
      trackEvent("Ad checkout started", { slot });
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      setSending(false);
    }
  }
  return (
    <LaunchShell className="ad-submit-page">
      <form className="lf ad-form" onSubmit={(e) => void checkout(e)}>
        <div className="lf-title">
          <span className="ad-eyebrow">
            <Megaphone /> Sidebar advertising
          </span>
          {ad ? (
            <>
              <h1>Edit your ad.</h1>
              <p>
                Changes show in the sidebar right away. Your subscription and
                paid week stay the same.
              </p>
            </>
          ) : (
            <>
              <h1>Put your product in the spotlight.</h1>
              <p>
                Start with your URL. Review your ad, then continue to secure
                checkout.
              </p>
            </>
          )}
        </div>
        <section className="lf-start">
          <h2>Start with your website</h2>
          <p>
            AI fills your product name, tagline and description. You can edit
            everything.
          </p>
          <label htmlFor="ad-website">
            Website URL <i>*</i>
          </label>
          <div>
            <input
              id="ad-website"
              required
              inputMode="url"
              placeholder="https://yourproduct.com"
              {...field("website")}
            />
            <button
              type="button"
              disabled={loading || sending}
              onClick={() => void fill()}
            >
              <Sparkles size={14} />
              {loading ? "Reading site…" : "Fill with AI"}
            </button>
          </div>
          {mediaNotice && (
            <p role="status" className="media-notice">
              {mediaNotice}
            </p>
          )}
        </section>
        <section className="lf-fields">
          <label>
            Product name <i>*</i>
            <input
              required
              maxLength={100}
              placeholder="Your product name"
              {...field("name")}
            />
          </label>
          <label>
            Tagline <i>*</i>
            <input
              required
              maxLength={80}
              placeholder="Tell founders why they should visit"
              {...field("tagline")}
            />
            <small>{values.tagline.length}/80</small>
          </label>
          <label>
            Description{" "}
            <textarea
              maxLength={2000}
              placeholder="A little more about your product"
              {...field("description")}
            />
          </label>
          <div>
            Product logo{" "}
            <small>
              Optional. We’ll use your product’s initial if you don’t upload
              one.
            </small>
            <LaunchMedia
              logo
              images={logo}
              change={setLogo}
              busy={busy || loading}
              setBusy={setBusy}
              error={setError}
            />
          </div>
          <div>
            Preview image{" "}
            <small>
              Fetched from your website when available. You can replace or
              remove it.
            </small>
            <LaunchMedia
              images={previewImages}
              change={setPreviewImages}
              maxImages={1}
              busy={busy || loading}
              setBusy={setBusy}
              error={setError}
            />
            {previewImages.length === 1 && (
              <button
                className="ad-replace-preview"
                type="button"
                disabled={busy || loading}
                onClick={() => setPreviewImages([])}
              >
                Remove preview image
              </button>
            )}
          </div>
        </section>
        <section>
          <h2>Choose your placement</h2>
          <div className="ad-slot-options">
            {(["left", "right"] as const).map((position) => (
              <label key={position}>
                <input
                  type="radio"
                  name="placement"
                  value={position}
                  checked={slot === position}
                  onChange={() => setSlot(position)}
                />
                <span>
                  {position === "left" ? "Left sidebar" : "Right sidebar"}
                </span>
              </label>
            ))}
          </div>
          <p className="spot-note">
            Your ad rotates with other advertisers in the selected sidebar.
          </p>
          <div
            className={`ad-live-preview ${previewImages[0] ? "with-preview-image" : ""}`}
          >
            <small>Ad preview</small>
            <AdArtwork
              logo={logo[0]}
              previewImage={previewImages[0]}
              name={values.name || "Your product"}
            />
            <strong>{values.name || "Your product name"}</strong>
            <p>{values.tagline || "Your product’s tagline appears here."}</p>
            <span>
              Visit website <ArrowRight size={13} />
            </span>
          </div>
        </section>
        {ad ? (
          <section className="spot-summary">
            {error && <p role="alert">{error}</p>}
            <button
              className="ad-checkout"
              disabled={loading || busy || sending}
            >
              {sending ? "Saving…" : "Save changes"}
              <ArrowRight />
            </button>
            <small>
              <a href="/dashboard/ads">Cancel</a>
            </small>
          </section>
        ) : (
          <section className="spot-summary">
            <div>
              <strong>{AD_PRICE_LABEL}</strong>
              <span>USD · Renews automatically every week</span>
            </div>
            <p>Manage or cancel your subscription from your ads dashboard.</p>
            <label className="ad-consent">
              <input
                type="checkbox"
                required
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                I agree to be charged $4.99 every week until I cancel. Any
                applicable taxes are shown at checkout.
              </span>
            </label>
            {error && <p role="alert">{error}</p>}
            <button
              className="ad-checkout"
              disabled={loading || busy || sending || !consent}
            >
              {sending ? "Opening checkout…" : "Continue to checkout"}
              <ArrowRight />
            </button>
            <small>
              <Lock size={12} /> Secure payment by Dodo Payments · Cancel any
              time ·{" "}
              <a href="/refund-policy" target="_blank">
                Refund policy
              </a>
            </small>
          </section>
        )}
      </form>
    </LaunchShell>
  );
}
