"use client";

import { useState } from "react";

type Preferences = {
  comments: boolean;
  milestones: boolean;
  digest: boolean;
  reports: boolean;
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
    <section id="email-settings" className="mt-12 border-t pt-8">
      <h2 className="text-xl font-bold text-[#232323]">Email notifications</h2>
      <div className="mt-4 grid gap-3">
        {OPTIONS.map((option) => (
          <label
            key={option.key}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#e6e8ee] bg-white p-4"
          >
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-orange-600"
              checked={preferences[option.key]}
              onChange={() => toggle(option.key)}
            />
            <span>
              <span className="block font-semibold text-[#232323]">
                {option.title}
              </span>
              <span className="block text-sm text-[#5b6272]">
                {option.detail}
              </span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          Couldn’t save that change. Please try again.
        </p>
      )}
    </section>
  );
}
