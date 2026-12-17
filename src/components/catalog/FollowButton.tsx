"use client";

import Link from "next/link";
import { useState } from "react";

/** Follow a maker to get a notification when they launch something new. */
export function FollowButton({
  makerId,
  signedIn,
  following,
  followers,
}: {
  makerId: string;
  signedIn: boolean;
  following: boolean;
  followers: number;
}) {
  const [state, setState] = useState({ following, followers });
  const [busy, setBusy] = useState(false);
  const label = `${state.followers.toLocaleString("en-US")} follower${state.followers === 1 ? "" : "s"}`;
  if (!signedIn)
    return (
      <span className="maker-follow">
        <Link
          className="follow-button"
          href={"/sign-in?returnTo=" + encodeURIComponent(`/makers/${makerId}`)}
        >
          Follow
        </Link>
        <small>{label}</small>
      </span>
    );
  return (
    <span className="maker-follow">
      <button
        type="button"
        className={state.following ? "follow-button on" : "follow-button"}
        aria-pressed={state.following}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const res = await fetch(`/api/makers/${makerId}/follow`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ on: !state.following }),
          }).catch(() => null);
          if (res?.ok) setState((await res.json()) as typeof state);
          setBusy(false);
        }}
      >
        {state.following ? "Following" : "Follow"}
      </button>
      <small>{label}</small>
    </span>
  );
}
