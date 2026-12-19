"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Globe,
  SquarePlay,
  Sparkles,
  Check,
  ChevronDown,
  Plus,
  Lock,
} from "lucide-react";
import { LaunchShell } from "./LaunchShell";
import { categoryFor } from "~/config/categories";
import { PLATFORMS, PRICING_MODELS } from "~/config/product-fields";
import { LaunchDetailsFields } from "./LaunchDetailsFields";
import { LaunchMedia } from "./LaunchMedia";
import { LaunchWeekPicker } from "./LaunchWeekPicker";
import {
  MIN_DIRECTORY_DESCRIPTION,
  websiteURL,
  detailsError,
  emptyDetails,
  type LaunchDetails,
} from "~/lib/launch";
import { DIRECTORY_PLANS } from "~/config/directory-service";
import {
  BUNDLE_DIRECTORY_PLAN,
  LAUNCH_PLANS,
  LAUNCH_PLAN_IDS,
  usd,
  type LaunchPlan,
} from "~/config/pricing";

import "~/styles/launch-form.css";
import { trackEvent } from "~/lib/analytics";

const bundledDirectories =
  DIRECTORY_PLANS[BUNDLE_DIRECTORY_PLAN].directoryCount;
const comparisons = [
  ["Launch week", "First free spot", "Any week you pick", "Any week you pick"],
  ["Feed position", "Standard", "Above free", "Above free"],
  ["Gold badge", "—", "Included", "Included"],
  ["Website link", "Dofollow with our badge", "Dofollow", "Dofollow"],
  ["Directory submissions", "—", "—", `${bundledDirectories} directories`],
];
const initial = { name: "", tagline: "", website: "" };
const SIGN_IN = "/sign-in?returnTo=%2Fdashboard%2Fproduct%2Fnew";

/**
 * A guest fills the form first and signs in when they press launch. Their
 * draft waits here meanwhile; back on the form, signed in, it is restored and
 * submitted for them.
 */
const DRAFT_KEY = "getlaunched-launch-draft";
const DRAFT_TTL = 24 * 60 * 60 * 1000;
type Draft = {
  values: typeof initial;
  details: LaunchDetails;
  logo: string[];
  gallery: string[];
  plan: LaunchPlan;
  week: string;
  savedAt: number;
};
function saveDraft(draft: Omit<Draft, "savedAt">) {
  // Images are data URLs; if the screenshots don't fit in storage, keep the
  // rest and let the maker add them again.
  for (const gallery of [draft.gallery, []])
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ ...draft, gallery, savedAt: Date.now() }),
      );
      return;
    } catch {}
}
function takeDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Draft;
    if (Date.now() - draft.savedAt > DRAFT_TTL) {
      localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    return LAUNCH_PLAN_IDS.includes(draft.plan) ? draft : null;
  } catch {
    return null;
  }
}
function dropDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {}
}

export function LaunchForm({
  signedIn,
  initialPlan,
}: {
  signedIn: boolean;
  initialPlan: LaunchPlan;
}) {
  const [values, setValues] = useState(initial);
  const [details, setDetails] = useState<LaunchDetails>(emptyDetails);
  const [logo, setLogo] = useState<string[]>([]);
  const [gallery, setGallery] = useState<string[]>([]);
  const [plan, setPlan] = useState<LaunchPlan>(initialPlan);
  const [week, setWeek] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ai, setAI] = useState("");
  const [mediaNotice, setMediaNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [resume, setResume] = useState(false);
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const draft = takeDraft();
    if (!draft) return;
    setValues({ ...initial, ...draft.values });
    setDetails({ ...emptyDetails, ...draft.details });
    setLogo(draft.logo);
    setGallery(draft.gallery);
    setPlan(draft.plan);
    setWeek(draft.week);
    if (signedIn) setResume(true);
  }, [signedIn]);
  const { name, tagline, website } = values;
  const { name: planName, cents: total } = LAUNCH_PLANS[plan];
  const missing = [
    !name.trim() && "Product Name",
    !tagline.trim() && "Tagline",
    !logo.length && "Logo",
    !website.trim() && "Website URL",
    plan === "Bundle" &&
      details.description.trim().length < MIN_DIRECTORY_DESCRIPTION &&
      `a Description (${MIN_DIRECTORY_DESCRIPTION}+ characters, for the directories)`,
  ].filter(Boolean);
  const hint = missing.length ? "Add " + missing.join(", ") + " first." : "";
  const pay = total ? "Pay " + usd(total) : "Launch free";
  function select(next: LaunchPlan) {
    setPlan(next);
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
    const draft = { values, details, logo, gallery, plan, week };
    if (!signedIn) {
      saveDraft(draft);
      window.location.assign(SIGN_IN);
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
          week,
          logo: logo[0],
          gallery,
        }),
      });
      if (res.status === 401) {
        saveDraft(draft);
        window.location.assign(SIGN_IN);
        return;
      }
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      dropDraft();
      trackEvent("Launch submitted", { plan });
      window.location.assign(result.url);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Couldn’t submit your product.",
      );
      setSending(false);
    }
  }
  // Back from signing in: the restored draft is in state now, so send it.
  const send = useRef(submit);
  useEffect(() => {
    send.current = submit;
  });
  useEffect(() => {
    if (!resume) return;
    setResume(false);
    void send.current();
  }, [resume]);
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
            Paste your URL, let AI fill the listing, then launch free or go
            Premium.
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
              placeholder="e.g. GetLaunched"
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
          <h2>Choose your launch</h2>
          <p>Launch free, or pay once for more visibility.</p>
        </div>
        <div className="lf-plans">
          {LAUNCH_PLAN_IDS.map((id) => {
            const option = LAUNCH_PLANS[id];
            return (
              <button
                type="button"
                key={id}
                aria-pressed={plan === id}
                onClick={() => select(id)}
              >
                <strong>
                  {option.name}
                  {plan === id && <b>Selected</b>}
                </strong>
                <p>{option.description}</p>
                <span className="lf-price">
                  {usd(option.cents)}
                  {option.cents > 0 && <small> one-time</small>}
                </span>
                <span className="lf-benefits">
                  {option.features.map((feature) => (
                    <span key={feature}>
                      <Check />
                      {feature}
                    </span>
                  ))}
                </span>
                <span className="lf-pick">
                  {plan === id ? "Selected" : "Choose"} <ArrowRight />
                </span>
              </button>
            );
          })}
        </div>
        <table>
          <thead>
            <tr>
              <th>What you get</th>
              <th>Free</th>
              <th>Premium</th>
              <th>Premium + {bundledDirectories}</th>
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
            {planName}
            <strong>{usd(total)}</strong>
          </div>
          <div>
            Total<strong>{usd(total)}</strong>
          </div>
          <button disabled={buttonDisabled}>
            {total ? pay + " and launch" : pay}
            <ArrowRight />
          </button>
          {hint && <p>{hint}</p>}
          {total > 0 && (
            <small>
              <Lock /> Secure checkout by Dodo Payments · One-time payment ·
              Full refund until your launch goes live (
              <a href="/refund-policy" target="_blank">
                refund policy
              </a>
              )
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
              {planName}
              {total > 0 && " · " + usd(total)}
            </strong>
            {total > 0 ? " one-time" : ""}
            <small>
              {!signedIn
                ? "You’ll sign in when you launch"
                : total
                  ? "One payment. No subscription."
                  : "Standard listing · No payment required"}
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
