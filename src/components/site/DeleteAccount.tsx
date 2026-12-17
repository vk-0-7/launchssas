"use client";
import { useState } from "react";
import { authClient } from "~/lib/auth-client";

/** Permanently deletes the account after typing DELETE. */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) throw new Error(result.error);
    } catch (e) {
      setError(
        (e instanceof Error && e.message) ||
          "Couldn’t delete your account. Please try again.",
      );
      setBusy(false);
      return;
    }
    // Only clears the cookie: the session itself is already gone.
    await authClient.signOut().catch(() => undefined);
    window.location.assign("/");
  }

  return (
    <section className="acct-card" aria-labelledby="delete-title">
      <h2 id="delete-title">Delete account</h2>
      <p>
        This permanently deletes your profile, launches, lists, comments,
        reviews and upvotes. Running ads are cancelled and directory submissions
        stop, without a refund. Listings already live on other directories stay
        there.
      </p>
      {!open ? (
        <button
          type="button"
          className="acct-button acct-danger"
          onClick={() => setOpen(true)}
        >
          Delete my account
        </button>
      ) : (
        <form
          className="acct-form"
          onSubmit={(e) => {
            e.preventDefault();
            void remove();
          }}
        >
          <label>
            Type DELETE to confirm
            <input
              autoFocus
              autoComplete="off"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
          <div className="acct-save">
            <button
              className="acct-button acct-danger"
              disabled={busy || confirm !== "DELETE"}
            >
              {busy ? "Deleting…" : "Delete forever"}
            </button>
            <button
              type="button"
              className="acct-text-button"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setConfirm("");
                setError("");
              }}
            >
              Keep my account
            </button>
            {error && <p role="alert">{error}</p>}
          </div>
        </form>
      )}
    </section>
  );
}
