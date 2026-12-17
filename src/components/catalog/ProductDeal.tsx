"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  RiArrowRightUpLine,
  RiCheckLine,
  RiFileCopyLine,
  RiGiftLine,
} from "react-icons/ri";

export type Deal = {
  title: string;
  code: string | null;
  url: string | null;
  endsAt: string | null;
};

const endFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function dealEnds(endsAt: string | null) {
  return endsAt ? "Ends " + endFormat.format(new Date(endsAt)) : "";
}

/** A launch deal: the offer, a code to copy and a link to claim it. */
export function DealOffer({
  deal,
  fallbackUrl,
  compact = false,
}: {
  deal: Deal;
  fallbackUrl: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (!deal.code) return;
    try {
      await navigator.clipboard.writeText(deal.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className={compact ? "deal-offer compact" : "deal-offer"}>
      <p>
        <RiGiftLine aria-hidden="true" />
        <strong>{deal.title}</strong>
        {deal.endsAt && <small>{dealEnds(deal.endsAt)}</small>}
      </p>
      <div>
        {deal.code && (
          <button
            type="button"
            className="deal-code"
            onClick={() => void copy()}
            aria-label={`Copy code ${deal.code}`}
          >
            <code>{deal.code}</code>
            {copied ? (
              <RiCheckLine aria-hidden="true" />
            ) : (
              <RiFileCopyLine aria-hidden="true" />
            )}
            <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
          </button>
        )}
        <a
          className="deal-claim"
          href={deal.url ?? fallbackUrl}
          target="_blank"
          rel="nofollow sponsored noopener"
        >
          Get deal <RiArrowRightUpLine aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

/** The maker adds, changes or ends their launch deal. */
export function DealEditor({
  productId,
  deal,
}: {
  productId: string;
  deal: Deal | null;
}) {
  const router = useRouter();
  const [values, setValues] = useState({
    title: deal?.title ?? "",
    code: deal?.code ?? "",
    url: deal?.url ?? "",
    endsOn: deal?.endsAt?.slice(0, 10) ?? "",
  });
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const bind = (field: keyof typeof values) => ({
    value: values[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues({ ...values, [field]: e.target.value });
      setError("");
      setStatus("");
    },
  });

  async function send(method: "PUT" | "DELETE") {
    if (busy) return;
    if (method === "PUT" && values.title.trim().length < 3)
      return setError("Describe the offer, like “30% off the first year”.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/products/${productId}/deal`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "PUT" ? JSON.stringify(values) : undefined,
      });
      const result = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) throw new Error(result.error ?? "Couldn’t save the deal.");
      if (method === "DELETE")
        setValues({ title: "", code: "", url: "", endsOn: "" });
      setStatus(method === "PUT" ? "Deal saved." : "Deal removed.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save the deal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="product-tool" id="deal" aria-labelledby="deal-title">
      <h2 id="deal-title">Launch deal</h2>
      <p>
        Offer a discount or extended trial. It shows on this page and on the
        Deals page until it ends.
      </p>
      <form
        className="deal-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send("PUT");
        }}
      >
        <label className="wide">
          Offer
          <input
            maxLength={80}
            placeholder="30% off the first year"
            {...bind("title")}
          />
        </label>
        <label>
          <span>
            Code <small>optional</small>
          </span>
          <input maxLength={40} placeholder="LAUNCH30" {...bind("code")} />
        </label>
        <label>
          <span>
            Ends <small>optional</small>
          </span>
          <input type="date" {...bind("endsOn")} />
        </label>
        <label className="wide">
          <span>
            Deal link <small>optional · on your website</small>
          </span>
          <input
            inputMode="url"
            maxLength={500}
            placeholder="https://yourproduct.com/pricing"
            {...bind("url")}
          />
        </label>
        <div className="wide deal-form-actions">
          <button className="deal-save" disabled={busy}>
            {busy ? "Saving…" : deal ? "Update deal" : "Add deal"}
          </button>
          {deal && (
            <button
              type="button"
              className="deal-remove"
              disabled={busy}
              onClick={() => void send("DELETE")}
            >
              End deal
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          {status && <p role="status">{status}</p>}
        </div>
      </form>
    </section>
  );
}
