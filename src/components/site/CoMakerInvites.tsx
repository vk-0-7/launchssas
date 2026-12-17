"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Invite = {
  id: string;
  accepted: boolean;
  productId: string;
  productName: string;
  ownerName: string;
};

/** Co-maker invites to answer, and launches the person already joined. */
export function CoMakerInvites({ initial }: { initial: Invite[] }) {
  const router = useRouter();
  const [invites, setInvites] = useState(initial);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  if (!invites.length) return null;

  async function answer(invite: Invite, accept: boolean) {
    setBusy(invite.id);
    setError("");
    const res = await fetch(`/api/co-maker-invites/${invite.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accept }),
    }).catch(() => null);
    setBusy("");
    if (!res?.ok) {
      setError("Couldn’t save your answer. Try again.");
      return;
    }
    setInvites((list) =>
      accept
        ? list.map((item) =>
            item.id === invite.id ? { ...item, accepted: true } : item,
          )
        : list.filter((item) => item.id !== invite.id),
    );
    router.refresh();
  }

  return (
    <section id="invites" className="acct-card" aria-labelledby="invites-title">
      <h2 id="invites-title">Launches you made with others</h2>
      <ul className="acct-list">
        {invites.map((invite) => (
          <li key={invite.id}>
            <div>
              <strong>
                <Link href={`/products/${invite.productId}`}>
                  {invite.productName}
                </Link>
                {invite.accepted && <span>Co-maker</span>}
              </strong>
              <small>
                {invite.accepted
                  ? `With ${invite.ownerName}`
                  : `${invite.ownerName} invited you as a co-maker`}
              </small>
            </div>
            {invite.accepted ? (
              <button
                type="button"
                className="acct-button"
                disabled={busy === invite.id}
                onClick={() => void answer(invite, false)}
              >
                Leave
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="acct-button"
                  disabled={busy === invite.id}
                  onClick={() => void answer(invite, false)}
                >
                  Decline
                </button>
                <button
                  type="button"
                  className="acct-primary"
                  disabled={busy === invite.id}
                  onClick={() => void answer(invite, true)}
                >
                  Accept
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="acct-error">
          {error}
        </p>
      )}
    </section>
  );
}
