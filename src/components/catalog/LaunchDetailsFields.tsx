"use client";

import { Plus, X } from "lucide-react";
import { CATEGORY_NAMES } from "~/config/categories";
import { PLATFORMS, PRICING_MODELS } from "~/config/product-fields";
import type { LaunchDetails } from "~/lib/launch";

type TextField =
  | "audience"
  | "tech"
  | "social"
  | "appStore"
  | "playStore"
  | "github";

const TEXT_FIELDS: [TextField, string, string, number][] = [
  ["audience", "Built for", "Indie hackers, small agencies…", 160],
  ["tech", "Tech stack", "Next.js, Postgres, OpenAI…", 160],
  ["social", "Social URL", "https://x.com/yourname", 500],
  ["appStore", "App Store link", "https://apps.apple.com/…", 500],
  ["playStore", "Google Play link", "https://play.google.com/store/…", 500],
  ["github", "GitHub repository", "https://github.com/you/project", 500],
];

/**
 * The optional "More details" fields, shared by the launch and edit forms:
 * category, pricing, platforms, links and a short FAQ.
 */
export function LaunchDetailsFields({
  details,
  change,
}: {
  details: LaunchDetails;
  change: (patch: Partial<LaunchDetails>) => void;
}) {
  const faq = details.faq;
  const setFaq = (index: number, patch: Partial<LaunchDetails["faq"][0]>) =>
    change({
      faq: faq.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    });

  return (
    <section className="lf-fields">
      <label>
        Category
        <select
          value={details.category}
          onChange={(e) => change({ category: e.target.value })}
        >
          <option value="">Choose a category</option>
          {CATEGORY_NAMES.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <div className="lf-pair">
        <label>
          Pricing
          <select
            value={details.pricing}
            onChange={(e) =>
              change({ pricing: e.target.value as LaunchDetails["pricing"] })
            }
          >
            <option value="">Choose a pricing model</option>
            {PRICING_MODELS.map((model) => (
              <option key={model}>{model}</option>
            ))}
          </select>
        </label>
        <label>
          Price
          <input
            maxLength={40}
            placeholder="From $9/month"
            value={details.price}
            onChange={(e) => change({ price: e.target.value })}
          />
        </label>
      </div>
      <fieldset className="lf-chips">
        <legend>Platforms</legend>
        {PLATFORMS.map((platform) => {
          const on = details.platforms.includes(platform);
          return (
            <label key={platform} className={on ? "on" : undefined}>
              <input
                type="checkbox"
                checked={on}
                onChange={() =>
                  change({
                    platforms: on
                      ? details.platforms.filter((p) => p !== platform)
                      : [...details.platforms, platform],
                  })
                }
              />
              {platform}
            </label>
          );
        })}
      </fieldset>
      {TEXT_FIELDS.map(([field, label, placeholder, max]) => (
        <label key={field}>
          {label}
          <input
            inputMode={max === 500 ? "url" : undefined}
            maxLength={max}
            placeholder={placeholder}
            value={details[field]}
            onChange={(e) => change({ [field]: e.target.value })}
          />
        </label>
      ))}
      <fieldset className="lf-faq">
        <legend>
          FAQ <small>Up to 6 questions buyers ask before signing up</small>
        </legend>
        {faq.map((item, i) => (
          <div key={i}>
            <input
              aria-label={`Question ${i + 1}`}
              maxLength={160}
              placeholder="Question"
              value={item.question}
              onChange={(e) => setFaq(i, { question: e.target.value })}
            />
            <textarea
              aria-label={`Answer ${i + 1}`}
              maxLength={800}
              placeholder="Answer"
              value={item.answer}
              onChange={(e) => setFaq(i, { answer: e.target.value })}
            />
            <button
              type="button"
              aria-label={`Remove question ${i + 1}`}
              onClick={() => change({ faq: faq.filter((_, j) => j !== i) })}
            >
              <X />
            </button>
          </div>
        ))}
        {faq.length < 6 && (
          <button
            type="button"
            className="lf-faq-add"
            onClick={() =>
              change({ faq: [...faq, { question: "", answer: "" }] })
            }
          >
            <Plus /> Add a question
          </button>
        )}
      </fieldset>
    </section>
  );
}
