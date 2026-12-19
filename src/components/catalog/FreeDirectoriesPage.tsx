"use client";

import { Globe2 } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  RiArrowRightLine,
  RiCheckLine,
  RiFileList3Line,
  RiGiftLine,
  RiLoginCircleLine,
  RiRocketLine,
} from "react-icons/ri";
import {
  DIRECTORY_PLANS,
  FREE_DIRECTORY_PLAN,
  ORDER_PLAN_IDS,
  ORDER_PLANS,
  type OrderPlan,
} from "~/config/directory-service";
import { DirectoryOrderDialog } from "./DirectoryOrderDialog";
import { LaunchFooter } from "./LaunchFooter";
import { LaunchHeader } from "./LaunchHeader";
import "~/styles/catalog.css";
import "~/styles/launches.css";
import "~/styles/directories.css";
import "~/styles/free-directories.css";

const FREE = FREE_DIRECTORY_PLAN.directoryCount;

const STEPS = [
  [
    "Sign in and paste your website",
    "We read your site and fill in the name, tagline, description and logo. You check them.",
    RiLoginCircleLine,
  ],
  [
    "Our agent submits for you",
    `It fills in the forms on ${FREE} directories with an open submission form. No card, and no email to connect.`,
    RiRocketLine,
  ],
  [
    "Follow every listing",
    "Your dashboard shows each directory, its status and the listing link once it goes live.",
    RiFileList3Line,
  ],
] as const;

const FEATURES: Record<OrderPlan, string[]> = {
  free: [
    `${FREE} directories with an open submission form`,
    "No card, no email setup",
    "AI-filled listing details you can edit",
    "Live status and listing links on your dashboard",
    "Add 100 or 300 more anytime",
  ],
  starter: [
    "100 directories, the free listing on each",
    "Sign-ups and email confirmations done for you",
    "AI-filled listing details you can edit",
    "Live status and listing links on your dashboard",
    "Links tagged with UTM so you see the traffic",
  ],
  growth: [
    "300 directories, the free listing on each",
    "Sign-ups and email confirmations done for you",
    "AI-filled listing details you can edit",
    "Live status and listing links on your dashboard",
    "Links tagged with UTM so you see the traffic",
  ],
};

const FAQ = [
  [
    "Is it really free?",
    `Yes. It’s our Christmas gift to makers: ${FREE} directory submissions, no card needed. One free submission per account.`,
  ],
  [
    "Which directories are included?",
    `The ${FREE} listed above: startup, SaaS and AI directories with an open submission form, picked from the ones that accept products most often. If one can’t list your product, we swap in another.`,
  ],
  [
    "Why don’t I need to connect an email?",
    "These directories take a submission straight from their form. Directories that need an account send sign-up links by email; those are part of the paid plans, where we confirm the emails for you.",
  ],
  [
    "Can I get more directories later?",
    `Yes. Your dashboard offers ${DIRECTORY_PLANS.starter.directoryCount} more for $${DIRECTORY_PLANS.starter.price} or ${DIRECTORY_PLANS.growth.directoryCount} more for $${DIRECTORY_PLANS.growth.price}. They join the same order, so there’s nothing to fill in again.`,
  ],
  [
    "How long does it take?",
    "Most submissions finish within a few days. Each directory then reviews submissions on its own schedule, so some listings go live later. Your dashboard updates as they do.",
  ],
] as const;

/** The Christmas gift: 20 free directory submissions, with paid plans beside it. */
export function FreeDirectoriesPage({
  freeSites,
  initialOpen,
  initialUrl,
  initialPlan,
}: {
  freeSites: { domain: string; name: string }[];
  initialOpen: boolean;
  initialUrl: string;
  initialPlan: OrderPlan;
}) {
  const [website, setWebsite] = useState(initialUrl);
  const [plan, setPlan] = useState<OrderPlan>(initialPlan);
  const [fetchKey, setFetchKey] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);

  // After signing in, people come back here with their URL.
  useEffect(() => {
    if (initialOpen && !dialog.current?.open) {
      dialog.current?.showModal();
      if (initialUrl) setFetchKey((key) => key + 1);
    }
  }, [initialOpen, initialUrl]);

  function open(selected: OrderPlan, fetch = Boolean(website)) {
    setPlan(selected);
    if (!dialog.current?.open) dialog.current?.showModal();
    if (fetch) setFetchKey((key) => key + 1);
  }

  function begin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = event.currentTarget.querySelector("input")!;
    const value = website.trim();
    try {
      const url = new URL(value.includes("://") ? value : "https://" + value);
      if (
        !["https:", "http:"].includes(url.protocol) ||
        !url.hostname.includes(".") ||
        url.username ||
        url.password
      )
        throw new Error();
      setWebsite(url.href);
      open("free", true);
    } catch {
      field.setCustomValidity("Enter a public website such as example.com");
      field.reportValidity();
    }
  }

  function closed() {
    const url = new URL(window.location.href);
    if (url.searchParams.has("submit") || url.searchParams.has("url")) {
      url.searchParams.delete("submit");
      url.searchParams.delete("url");
      window.history.replaceState(null, "", url);
    }
  }

  return (
    <main className="launch-page directory-page free-page" id="top">
      <section className="weekly-feed">
        <LaunchHeader />
        <section className="free-hero" aria-labelledby="free-title">
          <p className="free-badge">
            <RiGiftLine aria-hidden="true" /> A Christmas gift from GetLaunched
          </p>
          <h1 id="free-title">
            Submit your product to <em>{FREE}+ directories</em>, free.
          </h1>
          <p className="free-lede">
            Sign in, paste your website, and our agent submits your product to{" "}
            {FREE} startup directories for you. No card, no email setup, no
            forms to fill in.
          </p>
          <form className="free-start" onSubmit={begin}>
            <Globe2 size={18} aria-hidden="true" />
            <input
              aria-label="Product website"
              type="text"
              inputMode="url"
              required
              maxLength={500}
              placeholder="yourproduct.com"
              value={website}
              onChange={(event) => {
                event.target.setCustomValidity("");
                setWebsite(event.target.value);
              }}
            />
            <button>
              Claim my free submission <RiArrowRightLine aria-hidden="true" />
            </button>
          </form>
          <ul className="free-points">
            {["No card needed", "Done for you", "Live status dashboard"].map(
              (point) => (
                <li key={point}>
                  <RiCheckLine aria-hidden="true" /> {point}
                </li>
              ),
            )}
          </ul>
        </section>

        <section id="plans" className="guide-block">
          <div className="directory-heading">
            <div>
              <h2>Start free, add more when you’re ready</h2>
              <p>
                The free plan is yours to keep. Paid plans add directories that
                need a sign-up, and we confirm the emails for you.
              </p>
            </div>
          </div>
          <div className="directory-plans free-plans">
            {ORDER_PLAN_IDS.map((id) => {
              const item = ORDER_PLANS[id];
              const free = id === "free";
              return (
                <div key={id} data-popular={free}>
                  <h3>
                    {free ? "Christmas gift" : item.name}{" "}
                    <span>
                      {free
                        ? "Free"
                        : id === "growth"
                          ? "Best value"
                          : "One-time"}
                    </span>
                  </h3>
                  <p>
                    {free
                      ? `${item.directoryCount} directories, submitted for you.`
                      : `Submit your product to ${item.directoryCount} startup, SaaS and AI directories.`}
                  </p>
                  <p className="directory-price">
                    <strong>${item.price}</strong> {free ? "forever" : "once"}
                  </p>
                  <ul>
                    {FEATURES[id].map((feature) => (
                      <li key={feature}>
                        <RiCheckLine aria-hidden="true" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <button type="button" onClick={() => open(id)}>
                    {free
                      ? "Claim free submission"
                      : `Submit to ${item.directoryCount} directories`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section id="how" className="guide-block">
          <h2>How it works</h2>
          <ol className="guide-steps">
            {STEPS.map(([title, details, Icon]) => (
              <li key={title}>
                <span className="guide-icon">
                  <Icon aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{details}</p>
              </li>
            ))}
          </ol>
        </section>

        {freeSites.length > 0 && (
          <section id="included" className="guide-block">
            <div className="directory-heading">
              <div>
                <h2>Your {freeSites.length} free directories</h2>
                <p>
                  Open submission forms, so they need nothing from you but your
                  product. If one can’t list it, we swap in another.
                </p>
              </div>
            </div>
            <ol className="free-sites">
              {freeSites.map((site) => (
                <li key={site.domain}>
                  <span className="free-site-mark" aria-hidden="true">
                    {site.name.charAt(0).toUpperCase()}
                  </span>
                  <span>
                    <strong>{site.name}</strong>
                    <small>{site.domain}</small>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section id="faq" className="guide-block guide-faq">
          <h2>Frequently asked questions</h2>
          <div>
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="guide-block free-final">
          <h2>Your free submission is waiting.</h2>
          <button type="button" onClick={() => open("free")}>
            Claim it now <RiArrowRightLine aria-hidden="true" />
          </button>
        </section>
        <LaunchFooter />
      </section>
      <div className="catalog-shell dialog-shell">
        <DirectoryOrderDialog
          dialog={dialog}
          website={website}
          setWebsite={setWebsite}
          plan={plan}
          onPlanChange={setPlan}
          fetchKey={fetchKey}
          onClosed={closed}
          plans={ORDER_PLAN_IDS}
          returnPath="/free-directories"
        />
      </div>
    </main>
  );
}
