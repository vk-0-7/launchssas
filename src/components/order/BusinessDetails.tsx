"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { OrderView } from "~/lib/order-view";

type Details = OrderView["details"];

/** Details used for the directories that aren't submitted yet. */
export function BusinessDetails({
  orderId,
  initial,
  editable,
}: {
  orderId: string;
  initial: Details;
  editable: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    const response = await fetch(`/api/directories/order/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    }).catch(() => null);
    const result = (await response?.json().catch(() => null)) as {
      error?: string;
    } | null;
    setBusy(false);
    if (!response?.ok)
      return setError(result?.error ?? "Couldn’t save that. Try again.");
    setMessage("Saved. We’ll use this from the next submission.");
    router.refresh();
  }

  const field = (
    key: keyof Details,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label>
      {label}
      <input
        {...props}
        disabled={!editable}
        value={values[key]}
        onChange={(e) => {
          setMessage("");
          setValues({ ...values, [key]: e.target.value });
        }}
      />
    </label>
  );

  return (
    <form
      className="od-tab od-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h2>Business details</h2>
      <p className="od-muted">
        {editable
          ? "Some directories ask for a phone, address, maker name or city. Without a name or city we use “Anon” and San Francisco, and pricing comes from your website. Changes apply to directories we haven’t submitted yet. Both may be shown publicly, so use business details."
          : "These are the details we submitted."}
      </p>
      <div className="od-pair">
        {field("phone", "Business phone", {
          type: "tel",
          autoComplete: "tel",
          placeholder: "+1 555 010 0199",
          maxLength: 25,
        })}
        {field("address", "Business address", {
          placeholder: "Street, city, postcode, country",
          maxLength: 200,
        })}
        {field("makerName", "Maker name", {
          placeholder: "Anon",
          maxLength: 80,
        })}
        {field("city", "City", { placeholder: "San Francisco", maxLength: 80 })}
        {field("pricing", "Pricing", {
          placeholder: "Free, Freemium or Paid",
          maxLength: 40,
        })}
        {field("twitter", "X link", {
          placeholder: "x.com/you",
          maxLength: 500,
        })}
      </div>
      {field("tagline", "Tagline", { maxLength: 80, required: true })}
      <label>
        Description
        <textarea
          rows={5}
          required
          minLength={20}
          maxLength={2000}
          disabled={!editable}
          value={values.description}
          onChange={(e) => {
            setMessage("");
            setValues({ ...values, description: e.target.value });
          }}
        />
      </label>
      {field("tags", "Tags", {
        placeholder: "marketing, video, ai",
        maxLength: 160,
      })}
      {editable && (
        <div className="od-actions">
          <button className="od-primary" disabled={busy}>
            {busy ? "Saving…" : "Save details"}
          </button>
          <span role="status">{message}</span>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </form>
  );
}
