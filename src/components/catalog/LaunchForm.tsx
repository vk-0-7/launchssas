"use client";
import { useState } from "react";
import {
  ArrowRight,
  Globe,
  SquarePlay,
  Sparkles,
  Check,
  ChevronDown,
  Crown,
  Megaphone,
  Mail,
  Plus,
  X,
  Lock,
} from "lucide-react";
import { LaunchShell } from "./LaunchShell";
import { categoryFor } from "~/config/categories";
import { PLATFORMS, PRICING_MODELS } from "~/config/product-fields";
import { LaunchDetailsFields } from "./LaunchDetailsFields";
import { LaunchMedia } from "./LaunchMedia";
import { LaunchWeekPicker } from "./LaunchWeekPicker";
import {
  bundles,
  paidPlans,
  includesAd,
  totalFor,
  websiteURL,
  detailsError,
  emptyDetails,
  type LaunchDetails,
  type Plan,
} from "~/lib/launch";

import "~/styles/launch-form.css";

const features = {
  Premium: [
    "Gold badge and priority placement",
    "Launch story with 4+ backlinks",
    "Newsletter feature",
    "Skip the free queue",
  ],
  Growth: [
    "Premium badge, priority spot and launch story",
    "Manual submission to 60+ directories",
    "Homepage ad for one week",
  ],
  Takeover: [
    "Everything in Premium",
    "Manual submission to 100+ directories",
    "Feed banner for one week",
    "Homepage ad for one week",
    "Newsletter sponsorship",
  ],
};
const comparisons = [
  ["Launch week", "This week", "This week"],
  ["Feed position", "Standard", "Priority placement"],
  ["Verified gold badge", "—", "Included"],
  ["Product page backlink", "Nofollow", "Dofollow"],
  ["Newsletter recap", "—", "Featured"],
  ["Launch story", "—", "4+ backlinks"],
];
const initial = { name: "", tagline: "", website: "" };
export function LaunchForm({ preview }: { preview: boolean }) {
  const [values, setValues] = useState(initial);
  const [details, setDetails] = useState<LaunchDetails>(emptyDetails);
  const [logo, setLogo] = useState<string[]>([]);
  const [gallery, setGallery] = useState<string[]>([]);
  const [plan, setPlan] = useState<Plan>("Premium");
  const [week, setWeek] = useState("");
  const [ad, setAd] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ai, setAI] = useState("");
  const [mediaNotice, setMediaNotice] = useState("");
  const [sending, setSending] = useState(false);
  const { name, tagline, website } = values;
  const total = totalFor(plan, ad);
  const missing = [
    !name.trim() && "Product Name",
    !tagline.trim() && "Tagline",
    !logo.length && "Logo",
    !website.trim() && "Website URL",
  ].filter(Boolean);
  const hint = missing.length ? "Add " + missing.join(", ") + " first." : "";
  const pay = total ? "Pay $" + total : "Launch free";
  function select(next: Plan) {
    setPlan(next);
    setAd(false);
    setError("");
  }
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
  async function assist(mode: string) {
    setAI(mode);
    setError("");
    try {
      const res = await fetch("/api/launch/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "Fill"
            ? { mode, website }
            : { mode, description: details.description },
        ),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      const {
        logo: fetchedLogo,
        previewImage,
        mediaNotice: notice,
        ...facts
      } = result;
      const text = (value: unknown) =>
        typeof value === "string" ? value : undefined;
      setValues((previous) => ({
        ...previous,
        name: text(facts.name) ?? previous.name,
        tagline: text(facts.tagline) ?? previous.tagline,
      }));
      const platforms: unknown = facts.platforms;
      setDetails((previous) => ({
        ...previous,
        description: text(facts.description) ?? previous.description,
        category:
          facts.category === undefined
            ? previous.category
            : text(facts.category)
              ? categoryFor(facts.category).name
              : "",
        // Keep what the maker already chose; fill only what's still empty.
        pricing: previous.pricing
          ? previous.pricing
          : (PRICING_MODELS.find((model) => model === facts.pricing) ?? ""),
        platforms:
          previous.platforms.length || !Array.isArray(platforms)
            ? previous.platforms
            : PLATFORMS.filter((p) => platforms.includes(p)),
      }));
      if (mode === "Fill") {
        if (fetchedLogo)
          setLogo((current) => (current.length ? current : [fetchedLogo]));
        if (previewImage)
          setGallery((current) =>
            current.includes(previewImage)
              ? current
              : [...current, previewImage].slice(0, 6),
          );
        setMediaNotice(notice ?? "");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setAI("");
    }
  }
  async function submit() {
    if (busy || sending || ai) return;
    if (hint) return setError(hint);
    if (!websiteURL.safeParse(website).success)
      return setError("Enter a valid website URL.");
    const problem = detailsError(details);
    if (problem) return setError(problem);
    if (preview) {
      setError("This is a preview. Sign in to submit a product.");
      return;
    }
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          tagline,
          website,
          details,
          plan,
          homepageAd: ad,
          week,
          logo: logo[0],
          gallery,
        }),
      });
      if (res.status === 401) {
        window.location.assign(
          "/sign-in?returnTo=%2Fdashboard%2Fproduct%2Fnew",
        );
        return;
      }
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      window.location.assign(result.url);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Couldn’t submit your product.",
      );
      setSending(false);
    }
  }
  const media = { busy: busy || !!ai, setBusy, error: setError };
  const buttonDisabled = busy || sending || !!ai;
  return (
    <LaunchShell className="lf-page">
      <form
        className="lf"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="lf-title">
          <h1>Launch a product</h1>
          <p>
            Paste your URL, let AI fill the listing, then launch free or pick a
            one-time boost.
          </p>
        </div>
        <section className="lf-start">
          <h2>Start with your URL</h2>
          <p>
            Paste your site and let AI fill the name, tagline and description.
            Then tweak what matters.
          </p>
          <label htmlFor="start-url">Website URL</label>
          <div>
            <input
              id="start-url"
              inputMode="url"
              placeholder="https://www.example.com/"
              {...bind("website")}
            />
            <button
              type="button"
              disabled={buttonDisabled}
              onClick={() => void assist("Fill")}
            >
              {ai === "Fill" ? "Reading site…" : "Fill with AI"}
            </button>
          </div>
          {mediaNotice && (
            <p role="status" className="media-notice">
              {mediaNotice}
            </p>
          )}
        </section>
        <div className="lf-heading">
          <h2>The essentials</h2>
          <p>Only these are needed to launch.</p>
        </div>
        <section className="lf-fields">
          <label>
            Product Name <i>*</i>
            <input
              required
              maxLength={100}
              placeholder="e.g. ListMySaaS"
              {...bind("name")}
            />
          </label>
          <label>
            Tagline <i>*</i>
            <input
              required
              maxLength={80}
              placeholder="A short, catchy description (max 80 chars)"
              {...bind("tagline")}
            />
            <small>{tagline.length}/80</small>
          </label>
          <div>
            <label htmlFor="description">Description</label>
            <div className="lf-editor">
              <div>
                <Sparkles /> AI{" "}
                {["Improve", "Shorter", "Punchier", "Story"].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={buttonDisabled || !details.description.trim()}
                    onClick={() => void assist(mode)}
                  >
                    {ai === mode ? "Working…" : mode}
                  </button>
                ))}
              </div>
              <textarea
                id="description"
                maxLength={2000}
                placeholder="What does it do? Who is it for? Why did you build it?"
                {...bind("description")}
              />
              <small>{details.description.length}/2000</small>
            </div>
          </div>
          <label>
            Website URL <i>*</i>
            <span>
              <Globe />
              <input
                required
                inputMode="url"
                placeholder="https://yourproduct.com"
                {...bind("website")}
              />
            </span>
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
            <small>
              A YouTube, Loom or Vimeo link showcasing your product.
            </small>
          </label>
        </section>
        <div className="lf-heading orange">
          <h2>Boost this launch</h2>
          <p>Choose a bundle for more visibility or publish a free listing.</p>
        </div>
        <div className="lf-plans">
          {paidPlans.map((tier, i) => (
            <button
              type="button"
              key={tier}
              aria-pressed={plan === tier}
              onClick={() => select(tier)}
            >
              <strong>
                {tier}
                {plan === tier ? (
                  <b>Selected</b>
                ) : i === 1 ? (
                  <b>Recommended</b>
                ) : null}
              </strong>
              <p>
                {
                  [
                    "Everything a launch needs to stand out.",
                    "Launch plus backlinks and traffic that last.",
                    "Every placement in one launch.",
                  ][i]
                }
              </p>
              <span className="lf-price">
                ${bundles[tier]} <small>one-time</small>
              </span>
              <span className="lf-benefits">
                {features[tier].map((f) => (
                  <span key={f}>
                    <Check />
                    {f}
                  </span>
                ))}
              </span>
              <span className="lf-pick">
                {plan === tier ? "Selected" : "Choose " + tier} <ArrowRight />
              </span>
            </button>
          ))}
        </div>
        <section className="lf-choice">
          {hint && <p>{hint}</p>}Prefer a standard listing?{" "}
          <button type="button" onClick={() => select("Free")}>
            {plan === "Free" ? "Free launch selected" : "Launch free instead"}
          </button>
        </section>
        <button
          type="button"
          className="lf-option gold"
          aria-pressed={plan !== "Free"}
          onClick={() => select(plan === "Free" ? "Premium" : "Free")}
        >
          <Crown />
          <span>
            <strong>Premium · $39 once</strong>Priority placement, a gold badge,
            a dofollow link and a launch story.
          </span>
          {plan !== "Free" ? <Check /> : <Plus />}
        </button>
        <table>
          <thead>
            <tr>
              <th>What you get</th>
              <th>Free</th>
              <th>Premium</th>
            </tr>
          </thead>
          <tbody>
            {comparisons.map((row) => (
              <tr key={row[0]}>
                {row.map((v, i) => (
                  <td key={i}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <details className="green">
          <summary className="lf-option">
            <Megaphone />
            <span>
              <strong>Homepage ads</strong>Feature your product on the homepage
              from $19/week.
            </span>
            <ChevronDown />
          </summary>
          <label>
            <input
              type="checkbox"
              checked={includesAd(plan) || ad}
              disabled={includesAd(plan)}
              onChange={(e) => setAd(e.target.checked)}
            />{" "}
            One week of homepage placement{" "}
            {includesAd(plan) ? "· Included in " + plan : "· $19"}
          </label>
        </details>
        <details>
          <summary className="lf-option">
            <Globe />
            <span>
              <strong>Directory submission</strong>Get your product listed in up
              to 100+ directories.
            </span>
            <ChevronDown />
          </summary>
          <label>
            Directory package
            <select
              value={includesAd(plan) ? plan : ""}
              onChange={(e) => select((e.target.value || "Premium") as Plan)}
            >
              <option value="">No directory submission</option>
              <option value="Growth">
                Growth · 60+ directories · $217 total
              </option>
              <option value="Takeover">
                Takeover · 100+ directories · $335 total
              </option>
            </select>
          </label>
        </details>
        <details className="purple">
          <summary className="lf-option">
            <Mail />
            <span>
              <strong>Newsletter</strong>Reach founders with a newsletter
              feature or sponsorship.
            </span>
            <ChevronDown />
          </summary>
          <label>
            <input
              type="checkbox"
              checked={plan === "Takeover"}
              onChange={(e) =>
                select(e.target.checked ? "Takeover" : "Premium")
              }
            />{" "}
            Newsletter sponsorship · Takeover bundle ($335 total)
          </label>
        </details>
        <div className="lf-heading gray">
          <h2>When to launch</h2>
        </div>
        <LaunchWeekPicker
          free={plan === "Free"}
          value={week}
          change={setWeek}
        />
        <div className="lf-heading gray">
          <h2>Due today</h2>
        </div>
        <section className="lf-total">
          <div>
            <Check />
            {plan}
            <strong>${bundles[plan]}</strong>
            {plan !== "Free" && (
              <button
                type="button"
                aria-label="Remove plan"
                onClick={() => select("Free")}
              >
                <X />
              </button>
            )}
          </div>
          {ad && (
            <div>
              <Check />
              Homepage ad<strong>$19</strong>
              <button
                type="button"
                aria-label="Remove ad"
                onClick={() => setAd(false)}
              >
                <X />
              </button>
            </div>
          )}
          <div>
            Total<strong>${total}</strong>
          </div>
          <button disabled={buttonDisabled}>
            {total ? pay + " and launch" : pay}
            <ArrowRight />
          </button>
          {hint && <p>{hint}</p>}
          {total > 0 && (
            <small>
              <Lock /> Secure checkout by Dodo Payments · One-time payment
            </small>
          )}
        </section>
        <details className="purple">
          <summary className="lf-option">
            <Plus />
            <span>
              <strong>More details</strong>Optional · category, pricing,
              platforms, app links and FAQ
            </span>
            <ChevronDown />
          </summary>
          <LaunchDetailsFields details={details} change={change} />
        </details>
        <div className="lf-sticky">
          {error && <p role="alert">{error}</p>}
          <div>
            <strong>
              {plan}
              {ad ? " + ad" : ""} · ${total}
            </strong>
            {total > 0 ? " one-time" : ""}
            <small>
              {preview ? (
                <a href="/sign-in?returnTo=%2Fdashboard%2Fproduct%2Fnew">
                  Preview · Sign in to publish
                </a>
              ) : total ? (
                "One payment for everything selected. No subscription."
              ) : (
                "Standard listing · No payment required"
              )}
            </small>
          </div>
          <button disabled={buttonDisabled}>
            {sending ? "Submitting…" : busy ? "Processing…" : pay}
            <ArrowRight />
          </button>
        </div>
      </form>
    </LaunchShell>
  );
}
