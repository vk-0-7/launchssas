"use client";

import { ArrowRight, Check, Loader2, X } from "lucide-react";
import { type RefObject, useEffect, useState } from "react";
import {
  DIRECTORY_PLAN_IDS,
  ORDER_PLANS,
  type OrderPlan,
} from "~/config/directory-service";
import { CATEGORY_NAMES } from "~/config/categories";
import { LaunchMedia } from "./LaunchMedia";
import "~/styles/launch-form.css";
import { trackEvent } from "~/lib/analytics";

type Fields = {
  name: string;
  tagline: string;
  description: string;
  category: string;
  pricing: string;
  makerName: string;
};
const empty: Fields = {
  name: "",
  tagline: "",
  description: "",
  category: "",
  pricing: "",
  makerName: "",
};
const CATEGORIES = CATEGORY_NAMES;

function normalize(value: string) {
  const url = new URL(value.includes("://") ? value : "https://" + value);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    !url.hostname.includes(".") ||
    url.username ||
    url.password
  )
    throw new Error("Enter a public website such as example.com");
  return url.href;
}

/**
 * The directory submission order: paste a URL, check what we fetched,
 * then pay. Opens over the directories page.
 */
export function DirectoryOrderDialog({
  dialog,
  website,
  setWebsite,
  plan,
  onPlanChange,
  fetchKey,
  onClosed,
  plans = DIRECTORY_PLAN_IDS,
  returnPath = "/directories",
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  website: string;
  setWebsite: (value: string) => void;
  plan: OrderPlan;
  onPlanChange: (plan: OrderPlan) => void;
  /** The plans offered; the free gift page adds "free". */
  plans?: readonly OrderPlan[];
  /** The page to come back to after signing in. */
  returnPath?: string;
  /** Changes when the page asks for a fetch of `website`. */
  fetchKey: number;
  onClosed: () => void;
}) {
  const selectedPlan = ORDER_PLANS[plan];
  const free = plan === "free";
  const signIn = () =>
    "/sign-in?returnTo=" +
    encodeURIComponent(
      returnPath +
        "?submit=1&plan=" +
        plan +
        "&url=" +
        encodeURIComponent(website),
    );
  const [step, setStep] = useState<"url" | "details">("url");
  const [fields, setFields] = useState<Fields>(empty);
  const [logo, setLogo] = useState<string[]>([]);
  const [shots, setShots] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<"idle" | "fetching" | "paying">("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const media = { busy, setBusy, error: setError };

  async function fetchDetails(target: string) {
    let url: string;
    try {
      url = normalize(target.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enter a valid website.");
      return;
    }
    setWebsite(url);
    setState("fetching");
    setError("");
    try {
      const response = await fetch("/api/launch/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "Fill", website: url }),
      });
      if (response.status === 401) {
        window.location.assign(signIn());
        return;
      }
      const result = (await response.json().catch(() => ({}))) as Partial<
        Fields & {
          logo: string;
          previewImage: string;
          mediaNotice: string;
          error: string;
        }
      >;
      if (!response.ok) {
        // Reading the site failed: let them fill it in by hand.
        setError(
          (result.error ?? "We couldn’t read this website.") +
            " Fill in the details below.",
        );
      } else {
        setFields((current) => ({
          ...current,
          name: result.name ?? current.name,
          tagline: (result.tagline ?? current.tagline).slice(0, 80),
          description: result.description ?? current.description,
          category: result.category ?? current.category,
        }));
        if (result.logo) setLogo([result.logo]);
        if (result.previewImage) setShots([result.previewImage]);
        setNotice(result.mediaNotice ?? "");
      }
      setStep("details");
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setState("idle");
    }
  }

  // Opening with a URL from the page's hero form fetches straight away.
  useEffect(() => {
    if (fetchKey && website) void fetchDetails(website);
    // Only a new request (fetchKey) should start a fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchKey]);

  async function pay() {
    if (busy || state !== "idle") return;
    if (!logo[0]) return setError("Add a square logo.");
    if (fields.description.trim().length < 20)
      return setError("Write a description of at least 20 characters.");
    setState("paying");
    setError("");
    try {
      const response = await fetch("/api/directories/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          website,
          name: fields.name,
          tagline: fields.tagline,
          description: fields.description,
          category: fields.category,
          logo: logo[0],
          screenshot: shots[0] ?? "",
          details: {
            pricing: fields.pricing,
            tags: "",
            twitter: "",
            makerName: fields.makerName,
          },
        }),
      });
      if (response.status === 401) return window.location.assign(signIn());
      const result = (await response.json().catch(() => ({}))) as {
        url?: string;
        orderId?: string;
        error?: string;
      };
      if (result.orderId)
        return window.location.assign(
          `/dashboard/directories/${result.orderId}`,
        );
      if (!response.ok || !result.url)
        throw new Error(
          result.error ??
            (free
              ? "Your free submission could not be started."
              : "Checkout could not be started."),
        );
      if (!free) trackEvent("Directory checkout started", { plan });
      window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      setState("idle");
    }
  }

  const bind = (key: keyof Fields) => ({
    value: fields[key],
    onChange: (
      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      setFields({ ...fields, [key]: e.target.value });
      setError("");
    },
  });

  return (
    <dialog
      ref={dialog}
      className="catalog-dialog order-dialog"
      aria-labelledby="order-title"
      onClose={() => {
        setError("");
        onClosed();
      }}
      onCancel={(event) => {
        if (state === "paying") event.preventDefault();
      }}
    >
      <div className="catalog-dialog-body">
        <button
          type="button"
          className="catalog-dialog-close"
          aria-label="Close"
          disabled={state === "paying"}
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
        <h2 id="order-title">
          Submit to {selectedPlan.directoryCount} directories
          {free && " for free"}
        </h2>
        <p>
          We fetch your product details, you check them, and our agent submits
          your product for you.{" "}
          {free
            ? "A Christmas gift from GetLaunched: no card, no email setup."
            : `One payment of $${selectedPlan.price}.`}
        </p>
        <fieldset
          className="order-plan-options"
          disabled={state !== "idle" || busy}
        >
          <legend>Choose your plan</legend>
          {plans.map((id) => (
            <label key={id}>
              <input
                type="radio"
                name="directory-plan"
                value={id}
                checked={plan === id}
                onChange={() => onPlanChange(id)}
              />
              <span>
                <strong>{ORDER_PLANS[id].directoryCount} directories</strong>
                <small>
                  {id === "free"
                    ? "Free"
                    : `$${ORDER_PLANS[id].price} one-time`}
                </small>
              </span>
            </label>
          ))}
        </fieldset>
        {step === "url" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void fetchDetails(website);
            }}
          >
            <label>
              Product website
              <input
                type="text"
                inputMode="url"
                required
                maxLength={500}
                placeholder="yourproduct.com"
                value={website}
                onChange={(e) => {
                  setWebsite(e.target.value);
                  setError("");
                }}
              />
            </label>
            {error && (
              <p className="catalog-form-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="catalog-button catalog-primary"
              disabled={state === "fetching"}
            >
              {state === "fetching" ? (
                <>
                  <Loader2 className="order-spin" size={16} /> Reading your
                  website…
                </>
              ) : (
                <>
                  Fetch details <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>
        ) : (
          <form
            className="order-form"
            onSubmit={(event) => {
              event.preventDefault();
              void pay();
            }}
          >
            <p className="order-site">
              <span>{website}</span>
              <button type="button" onClick={() => setStep("url")}>
                Change
              </button>
            </p>
            <label>
              Product name
              <input required maxLength={100} {...bind("name")} />
            </label>
            <label>
              Tagline
              <input required maxLength={80} {...bind("tagline")} />
              <small>{fields.tagline.length}/80</small>
            </label>
            <label>
              Description
              <textarea
                required
                minLength={20}
                maxLength={2000}
                rows={5}
                {...bind("description")}
              />
            </label>
            <div className="order-row">
              <label>
                Category
                <input
                  required
                  maxLength={60}
                  list="order-categories"
                  {...bind("category")}
                />
                <datalist id="order-categories">
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category} />
                  ))}
                </datalist>
              </label>
              <label>
                Pricing
                <input
                  maxLength={40}
                  placeholder="Free, Freemium, $19/mo…"
                  {...bind("pricing")}
                />
              </label>
            </div>
            <label>
              Maker name (optional)
              <input maxLength={80} {...bind("makerName")} />
            </label>
            <div className="order-media">
              <div>
                <span>Logo</span>
                <LaunchMedia {...media} logo images={logo} change={setLogo} />
              </div>
              <div>
                <span>Screenshot</span>
                <LaunchMedia
                  {...media}
                  images={shots}
                  change={setShots}
                  maxImages={1}
                />
              </div>
            </div>
            {notice && <p className="order-notice">{notice}</p>}
            <ul className="order-includes">
              <li>
                <Check size={14} aria-hidden="true" />{" "}
                {selectedPlan.directoryCount} directories, free listing on each
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Live status and listing
                links on your dashboard
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Links tagged so you see
                directory traffic in analytics
              </li>
            </ul>
            {error && (
              <p className="catalog-form-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="catalog-button catalog-primary"
              disabled={busy || state !== "idle"}
            >
              {state === "paying"
                ? free
                  ? "Starting your submission…"
                  : "Opening checkout…"
                : free
                  ? "Submit for free"
                  : `Pay $${selectedPlan.price} and submit`}{" "}
              <ArrowRight size={16} />
            </button>
            {free ? (
              <p className="catalog-refund-note">
                One free submission per account. You can add 100 or 250 more
                directories from your dashboard later.
              </p>
            ) : (
              <p className="catalog-refund-note">
                Full refund until we start submitting, and the missed share back
                if we fall short.{" "}
                <a href="/refund-policy" target="_blank">
                  Refund policy
                </a>
              </p>
            )}
          </form>
        )}
      </div>
    </dialog>
  );
}
