"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  RiCheckLine,
  RiFileCopyLine,
  RiLoader4Line,
  RiPencilLine,
  RiRefreshLine,
  RiSendPlaneLine,
} from "react-icons/ri";
import { siteConfig } from "~/config/site";
import type { InboxState } from "~/lib/order-view";

/**
 * Where directories should email: an address on the customer's domain that
 * forwards to their GetLaunched inbox, or that inbox itself.
 */
export function CompanyEmail({
  initial,
  finished,
}: {
  initial: InboxState;
  finished: boolean;
}) {
  const router = useRouter();
  const [inbox, setInbox] = useState(initial);
  const own =
    inbox.listingEmail && inbox.listingEmail !== inbox.address
      ? inbox.listingEmail
      : "";
  const [email, setEmail] = useState(own);
  const [editing, setEditing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const verified = inbox.status === "verified";
  const pending = inbox.status === "pending";

  async function refresh() {
    const response = await fetch("/api/directories/inbox", {
      cache: "no-store",
    }).catch(() => null);
    if (response?.ok) setInbox((await response.json()) as InboxState);
  }
  // While a test email is on its way, check for it (in a visible tab, for
  // 15 minutes at most: each check wakes the database).
  useEffect(() => {
    if (verified) {
      router.refresh();
      return;
    }
    if (!pending) return;
    const until = Date.now() + 15 * 60_000;
    const timer = setInterval(() => {
      if (Date.now() > until) clearInterval(timer);
      else if (document.visibilityState === "visible") void refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [verified, pending, router]);

  async function save(mode: "direct" | "forward") {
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
    if (!response?.ok || !result)
      return setError(result?.error ?? "That didn’t work. Try again.");
    setInbox(result);
    setEditing(false);
  }

  if (!inbox.address)
    return (
      <div className="od-tab">
        <h2>Company email</h2>
        <p className="od-muted">
          Listing inboxes aren’t switched on yet. We’ll email you when you can
          finish setting up; your order is safe.
        </p>
      </div>
    );

  const setup = editing || !verified;
  const shownEmail = email || "listings@yourdomain.com";
  return (
    <div className="od-tab">
      <h2>Company email</h2>
      <p className="od-muted">
        Many directories need no email, so we submit to those right away. The
        rest send a sign-up link or code: connect your email and forward its
        mail to us so we can finish them. An address on your own domain looks
        more trustworthy, and some business sites require one. We read only mail
        that reaches your listing inbox, and delete it after 14 days.
      </p>
      {verified ? (
        <span className="od-pill" data-tone="live">
          <RiCheckLine /> Verified
        </span>
      ) : (
        <span className="od-pill" data-tone="wait">
          <RiLoader4Line />
          {pending ? "Waiting for the test mail" : "Not set up yet"}
        </span>
      )}

      {!setup ? (
        <div className="od-box">
          <p>
            Directories use <b>{inbox.listingEmail}</b>.
            {!own && " This is your GetLaunched inbox."}
          </p>
          {!finished && (
            <div className="od-actions">
              <button
                type="button"
                className="od-button"
                onClick={() => setEditing(true)}
              >
                <RiPencilLine />
                {own ? "Use another address" : "Use my own domain"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <form
          className="od-box"
          onSubmit={(e) => {
            e.preventDefault();
            void save("forward");
          }}
        >
          {editing && verified && (
            <p className="od-muted">
              Directories that need an account wait until the new address is
              verified.
            </p>
          )}
          <label>
            Your address
            <input
              type="email"
              required
              value={email}
              placeholder="listings@yourdomain.com"
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
            />
          </label>
          <ol>
            <li>
              Copy your forward address:
              <span className="od-copy">
                <code>{inbox.address}</code>
                <button
                  type="button"
                  className="od-link"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(inbox.address!)
                      .then(() => setCopied(true))
                      .catch(() => undefined)
                  }
                >
                  <RiFileCopyLine /> {copied ? "Copied" : "Copy"}
                </button>
              </span>
            </li>
            <li>
              In Gmail: gear icon, See all settings,{" "}
              <b>Forwarding and POP/IMAP</b>. Press{" "}
              <b>Add a forwarding address</b> and paste it. Gmail’s confirmation
              code shows up below within a minute.
            </li>
            <li>
              Still in Gmail: click the filter icon in the search bar, put{" "}
              <b>{shownEmail}</b> in To, press <b>Create filter</b>, tick{" "}
              <b>Forward it to</b> and pick the forward address. Only that
              address’s mail comes to us.
            </li>
            <li>
              Press <b>Send a test mail</b>. In about a minute this says
              Verified.
            </li>
          </ol>
          <p className="od-muted">
            A separate address like listings@yourdomain.com? Make it forward
            everything to the forward address. On Outlook or Cloudflare, add a
            rule that does the same.
            {siteConfig.email && (
              <>
                {" "}
                Stuck? Email{" "}
                <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>.
              </>
            )}
          </p>
          {inbox.mail.length > 0 && (
            <ul className="od-received">
              {inbox.mail.map((mail) => (
                <li key={mail.id}>
                  {mail.subject} <small>from {mail.fromAddress}</small>
                  {mail.codes.length > 0 && (
                    <code>{mail.codes.join(", ")}</code>
                  )}
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="od-actions">
            <button className="od-primary" disabled={sending || !email}>
              <RiSendPlaneLine />
              {sending
                ? "Sending…"
                : pending
                  ? "Send another test mail"
                  : "Send a test mail"}
            </button>
            {pending && (
              <button
                type="button"
                className="od-link"
                onClick={() => void refresh()}
              >
                <RiRefreshLine /> Refresh status
              </button>
            )}
            <button
              type="button"
              className="od-link"
              disabled={sending}
              onClick={() =>
                editing && verified ? setEditing(false) : void save("direct")
              }
            >
              {editing && verified
                ? "Cancel"
                : "Skip, use the GetLaunched inbox"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
