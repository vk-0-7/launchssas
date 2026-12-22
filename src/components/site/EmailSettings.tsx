"use client";

import { useState } from "react";

type Preferences = {
  comments: boolean;
  milestones: boolean;
  digest: boolean;
  reports: boolean;
  offers: boolean;
};

const OPTIONS: { key: keyof Preferences; title: string; detail: string }[] = [
  {
    key: "comments",
    title: "New comments",
    detail: "When someone comments on your launch or replies to you there.",
  },
  {
    key: "milestones",
    title: "Upvote milestones and rankings",
    detail:
      "Your first upvote, 10, 50, 100, 500 and 1,000 upvotes, and reaching the top 3 or #1 of the week.",
  },
  {
    key: "digest",
    title: "Weekly winners",
    detail: "Every Monday, last week’s top 3 launches.",
  },
  {
    key: "reports",
    title: "Weekly launch report",
    detail:
      "Every Monday, last week’s views, website clicks, upvotes and comments on your launches.",
  },
  {
    key: "offers",
    title: "Directory submission offers",
    detail:
      "At most two emails about having us submit your product to directories.",
  },
];

export function EmailSettings({ initial }: { initial: Preferences }) {
  const [preferences, setPreferences] = useState(initial);
  const [error, setError] = useState(false);

  async function toggle(key: keyof Preferences) {
    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    setError(false);
    const response = await fetch("/api/email/preferences", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ [key]: next[key] }),
    }).catch(() => null);
    if (!response?.ok) {
      setPreferences(preferences);
      setError(true);
    }
  }

  return (
    <section id="email-settings" className="acct-card">
      <h2>Email notifications</h2>
      <div className="acct-options">
        {OPTIONS.map((option) => (
          <label key={option.key}>
            <input
              type="checkbox"
              checked={preferences[option.key]}
              onChange={() => toggle(option.key)}
            />
            <span>
              <span className="acct-option-title">{option.title}</span>
              <span>{option.detail}</span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert">Couldn’t save that change. Please try again.</p>
      )}
    </section>
  );
}
