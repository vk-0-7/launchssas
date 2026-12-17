"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type InboxState = {
  address: string | null;
  listingEmail: string | null;
  status: string;
  verifySentAt: string | null;
  mail: {
    id: string;
    fromAddress: string;
    subject: string;
    codes: string[];
    receivedAt: string;
  }[];
};

const GUIDES = [
  [
    "Google Workspace",
    "Admin console → Apps → Google Workspace → Gmail → Routing → Add a rule for listings@ that also delivers to the inbox address below. Or create a Google Group listings@ with the inbox address as a member.",
  ],
  [
    "Gmail",
    "Settings → Forwarding and POP/IMAP → Add a forwarding address → paste the inbox address. Gmail sends a confirmation code, which appears below within a minute. Enter it in Gmail, then forward only mail sent to listings@ with a filter.",
  ],
  [
    "Microsoft 365 / Outlook",
    "Exchange admin center → Recipients → Mailboxes (or Groups) → listings@ → Mail flow settings → Forward to the inbox address, keeping a copy.",
  ],
  [
    "Cloudflare Email Routing",
    "Email → Routing rules → Create address listings@ → Send to an email → the inbox address, then verify it (the verification email appears below).",
  ],
] as const;

/**
 * Step after payment: where directories should email. Either forward an
 * address on the customer's domain to their GetLaunched inbox, or use the
 * inbox address directly.
 */
export function ListingEmailSetup({ initial }: { initial: InboxState }) {
  const router = useRouter();
  const [inbox, setInbox] = useState(initial);
  const [mode, setMode] = useState<"forward" | "direct">("forward");
  const [email, setEmail] = useState(
    initial.listingEmail && initial.listingEmail !== initial.address
      ? initial.listingEmail
      : "",
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // While a test email is on its way, check for it.
  useEffect(() => {
    if (inbox.status === "verified") {
      router.refresh();
      return;
    }
    const timer = setInterval(() => {
      void fetch("/api/directories/inbox", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((next: InboxState | null) => next && setInbox(next));
    }, 5000);
    return () => clearInterval(timer);
  }, [inbox.status, router]);

  async function save() {
    setSending(true);
    setError("");
    const response = await fetch("/api/directories/inbox", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mode === "direct" ? { mode } : { mode, email }),
    }).catch(() => null);
    const result = (await response?.json().catch(() => null)) as
      | (InboxState & { error?: string })
      | null;
    setSending(false);
    if (!response?.ok || !result) {
      setError(result?.error ?? "That didn’t work. Try again.");
      return;
    }
    setInbox(result);
  }

  if (!inbox.address)
    return (
      <p className="mt-8 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
        Listing inboxes aren’t switched on yet. We’ll email you when you can
        finish setting up; your order is safe.
      </p>
    );

  return (
    <section
      className="mt-8 rounded-2xl border-2 border-orange-500 bg-white p-5"
      aria-labelledby="listing-email-title"
    >
      <p className="text-xs font-bold tracking-wide text-orange-600 uppercase">
        One step left
      </p>
      <h2
        id="listing-email-title"
        className="mt-1 text-xl font-bold text-[#232323]"
      >
        Set the email directories should use
      </h2>
      <p className="mt-2 text-sm text-[#4b5160]">
        Directories send sign-up links and codes by email. We start submitting
        as soon as our agent can read them. Your private inbox:
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-2">
        <code className="rounded-lg bg-[#f3f4f6] px-3 py-1.5 text-sm">
          {inbox.address}
        </code>
        <button
          type="button"
          className="text-sm text-orange-600"
          onClick={() => {
            void navigator.clipboard.writeText(inbox.address!);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </p>

      <fieldset className="mt-5 grid gap-3">
        <legend className="sr-only">Listing email</legend>
        <label className="flex gap-3 rounded-xl border border-[#e3e5ea] p-3">
          <input
            type="radio"
            name="listing-mode"
            checked={mode === "forward"}
            onChange={() => setMode("forward")}
          />
          <span>
            <strong className="text-[#232323]">
              Use an address on my domain (recommended)
            </strong>
            <span className="block text-sm text-[#5b6272]">
              e.g. listings@yourdomain.com, forwarded to the inbox above. Looks
              more trustworthy, and some review sites require it.
            </span>
          </span>
        </label>
        <label className="flex gap-3 rounded-xl border border-[#e3e5ea] p-3">
          <input
            type="radio"
            name="listing-mode"
            checked={mode === "direct"}
            onChange={() => setMode("direct")}
          />
          <span>
            <strong className="text-[#232323]">
              Use the GetLaunched inbox address
            </strong>
            <span className="block text-sm text-[#5b6272]">
              Nothing to set up. Directory accounts are created with the inbox
              address.
            </span>
          </span>
        </label>
      </fieldset>

      {mode === "forward" && (
        <div className="mt-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-[#4b5160]">
            <li>
              Create an address such as <b>listings@yourdomain.com</b>.
            </li>
            <li>Forward it to the inbox address above (guides below).</li>
            <li>Enter it here and send a test email.</li>
          </ol>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-orange-600">
              How to set up forwarding
            </summary>
            <dl className="mt-2 space-y-2">
              {GUIDES.map(([name, text]) => (
                <div key={name}>
                  <dt className="font-semibold text-[#232323]">{name}</dt>
                  <dd className="text-[#4b5160]">{text}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[#5b6272]">
              Forward only this address, not your main inbox. We read only mail
              from the directory being submitted, and delete everything after 14
              days.
            </p>
          </details>
          <label className="mt-4 grid gap-1 text-sm font-semibold text-[#232323]">
            Listing email
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
              placeholder="listings@yourdomain.com"
              className="rounded-lg border border-[#d9dbe2] px-3 py-2 font-normal"
            />
          </label>
        </div>
      )}

      {inbox.status === "pending" && mode === "forward" && (
        <p
          className="mt-4 rounded-lg bg-sky-50 p-3 text-sm text-sky-800"
          role="status"
        >
          Test email sent to <b>{inbox.listingEmail}</b>. Waiting for it to
          arrive in your inbox… If it doesn’t within a few minutes, check the
          forwarding and send another.
        </p>
      )}
      {error && (
        <p className="mt-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={sending || (mode === "forward" && !email)}
        onClick={() => void save()}
        className="mt-4 rounded-xl bg-orange-600 px-4 py-2 text-white disabled:opacity-50"
      >
        {sending
          ? "Saving…"
          : mode === "direct"
            ? "Use the inbox address"
            : inbox.status === "pending"
              ? "Send another test email"
              : "Send test email"}
      </button>

      {inbox.mail.length > 0 && (
        <div className="mt-5 border-t border-[#eceef2] pt-4">
          <h3 className="text-sm font-semibold text-[#232323]">
            Recently received
          </h3>
          <ul className="mt-2 space-y-2 text-sm">
            {inbox.mail.map((mail) => (
              <li key={mail.id}>
                <span className="text-[#232323]">{mail.subject}</span>{" "}
                <span className="text-[#5b6272]">from {mail.fromAddress}</span>
                {mail.codes.length > 0 && (
                  <span className="ml-2 rounded bg-[#f3f4f6] px-2 py-0.5 font-mono">
                    {mail.codes.join(", ")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
