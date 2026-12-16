"use client";

import { useEffect, useId, useRef, useState } from "react";
import { RiFlagLine } from "react-icons/ri";
import { signInHere } from "./UpvoteButton";

export type ReportTarget = { type: "launch" | "comment"; id: string };

const REASONS = [
  ["spam", "Spam or self-promotion"],
  ["inappropriate", "Offensive or inappropriate"],
  ["broken", "Broken, misleading or a scam"],
  ["other", "Something else"],
] as const;

/** A modal form that sends a report to the admins. */
export function ReportDialog({
  target,
  onClose,
}: {
  target: ReportTarget | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (target) {
      setReason("");
      setDetails("");
      setState("idle");
      setError("");
      if (!element.open) element.showModal();
    } else if (element.open) element.close();
  }, [target]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!target || state === "sending") return;
    if (!reason) return setError("Choose a reason.");
    setState("sending");
    setError("");
    const response = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: target.type,
        targetId: target.id,
        reason,
        details,
      }),
    }).catch(() => null);
    if (response?.status === 401) {
      window.location.assign(signInHere());
      return;
    }
    if (response?.ok) return setState("done");
    const result = (await response?.json().catch(() => null)) as {
      error?: string;
    } | null;
    setError(result?.error ?? "Your report couldn’t be sent. Try again.");
    setState("idle");
  }

  const what = target?.type === "comment" ? "comment" : "launch";
  return (
    <dialog
      ref={dialog}
      className="report-dialog"
      onClose={onClose}
      aria-labelledby={titleId}
    >
      {state === "done" ? (
        <div className="report-done">
          <h2 id={titleId}>Thanks for letting us know</h2>
          <p>We’ll review this {what} and act on it if it breaks our rules.</p>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      ) : (
        <form onSubmit={send}>
          <h2 id={titleId}>Report this {what}</h2>
          <fieldset>
            <legend>What’s wrong?</legend>
            {REASONS.filter(
              ([value]) => value !== "broken" || target?.type === "launch",
            ).map(([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="reason"
                  value={value}
                  checked={reason === value}
                  onChange={() => setReason(value)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="report-details">
            Anything else we should know? (optional)
            <textarea
              rows={3}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="report-actions">
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={state === "sending"}>
              {state === "sending" ? "Sending…" : "Send report"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

/** "Report" link for a launch page. */
export function ReportLaunchButton({
  productId,
  signedIn,
}: {
  productId: string;
  signedIn: boolean;
}) {
  const [target, setTarget] = useState<ReportTarget | null>(null);
  return (
    <>
      <button
        type="button"
        className="report-link"
        onClick={() =>
          signedIn
            ? setTarget({ type: "launch", id: productId })
            : window.location.assign(signInHere())
        }
      >
        <RiFlagLine aria-hidden="true" /> Report
      </button>
      <ReportDialog target={target} onClose={() => setTarget(null)} />
    </>
  );
}
