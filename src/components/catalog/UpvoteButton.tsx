"use client";
import { useEffect, useState } from "react";
import { RiArrowUpLine } from "react-icons/ri";
import { authClient } from "~/lib/auth-client";
import { trackEvent } from "~/lib/analytics";

/** Sign-in URL that returns to the current page (and section) afterwards. */
export function signInHere(hash = "") {
  const here = window.location.pathname + window.location.search + hash;
  return "/sign-in?returnTo=" + encodeURIComponent(here);
}

export function UpvoteButton({
  productId,
  name,
  score,
  voted,
  className = "upvote",
  label,
}: {
  productId: string;
  name: string;
  score: number;
  voted: boolean;
  className?: string;
  label?: string;
}) {
  const { data: session, isPending } = authClient.useSession();
  const [state, setState] = useState({ score, voted });
  const [busy, setBusy] = useState(false);
  // The board learns the visitor's votes after the first render.
  useEffect(() => setState((old) => ({ ...old, voted })), [voted]);

  async function toggle() {
    if (busy || isPending) return;
    if (!session?.user) {
      window.location.assign(signInHere());
      return;
    }
    const before = state;
    const next = !state.voted;
    setBusy(true);
    setState({ voted: next, score: state.score + (next ? 1 : -1) });
    try {
      const response = await fetch(`/api/products/${productId}/vote`, {
        method: next ? "PUT" : "DELETE",
      });
      if (response.status === 401) {
        window.location.assign(signInHere());
        return;
      }
      if (!response.ok) throw new Error();
      if (next) trackEvent("Upvote");
      setState((await response.json()) as { score: number; voted: boolean });
    } catch {
      setState(before);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className={className}
      aria-label={
        session?.user
          ? `${state.voted ? "Remove upvote from" : "Upvote"} ${name}`
          : `Sign in to upvote ${name}`
      }
      aria-pressed={state.voted}
      aria-busy={busy}
      onClick={toggle}
    >
      <RiArrowUpLine />
      {label && (
        <span className="upvote-label">
          {state.voted ? "Upvoted" : label} ·
        </span>
      )}
      {state.score}
    </button>
  );
}
