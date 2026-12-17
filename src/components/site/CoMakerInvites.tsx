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
    <section id="invites" className="mt-10" aria-labelledby="invites-title">
      <h2 id="invites-title" className="text-lg font-bold text-[#232323]">
        Launches you made with others
      </h2>
      <ul className="mt-3 grid gap-3">
        {invites.map((invite) => (
          <li
            key={invite.id}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e3e5ea] bg-white px-4 py-3"
          >
            <span className="min-w-0 flex-1 text-sm text-[#5b6272]">
              <Link
                className="font-semibold text-[#232323]"
                href={`/products/${invite.productId}`}
              >
                {invite.productName}
              </Link>{" "}
              {invite.accepted
                ? `· with ${invite.ownerName}`
                : `· ${invite.ownerName} invited you as a co-maker`}
            </span>
            {invite.accepted ? (
              <button
                type="button"
                className="text-sm text-[#8a91a0] hover:text-red-700"
                disabled={busy === invite.id}
                onClick={() => void answer(invite, false)}
              >
                Leave
              </button>
            ) : (
              <span className="flex gap-2">
                <button
                  type="button"
                  className="rounded-lg bg-orange-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
                  disabled={busy === invite.id}
                  onClick={() => void answer(invite, true)}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-[#d9dbe2] px-3 py-1.5 text-sm text-[#232323] disabled:opacity-50"
                  disabled={busy === invite.id}
                  onClick={() => void answer(invite, false)}
                >
                  Decline
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
