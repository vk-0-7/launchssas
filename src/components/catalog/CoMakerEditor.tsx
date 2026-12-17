"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Invite = {
  id: string;
  email: string;
  name: string | null;
  accepted: boolean;
};

type ApiInvite = {
  id: string;
  email: string;
  acceptedAt: string | null;
  user: { name: string | null } | null;
};

const toInvite = (row: ApiInvite): Invite => ({
  id: row.id,
  email: row.email,
  name: row.user?.name ?? null,
  accepted: !!row.acceptedAt,
});

/** The owner invites teammates, who show as makers once they accept. */
export function CoMakerEditor({
  productId,
  initial,
}: {
  productId: string;
  initial: Invite[];
}) {
  const router = useRouter();
  const [invites, setInvites] = useState(initial);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function call(path: string, method: string, body?: unknown) {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/products/${productId}/co-makers${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as {
      invites?: ApiInvite[];
      error?: string;
    } | null;
    setBusy(false);
    if (!res?.ok || !data?.invites) {
      setError(data?.error ?? "Something went wrong. Try again.");
      return false;
    }
    setInvites(data.invites.map(toInvite));
    router.refresh();
    return true;
  }

  return (
    <section
      className="product-tool"
      id="co-makers"
      aria-labelledby="co-makers-title"
    >
      <h2 id="co-makers-title">Co-makers</h2>
      <p>
        Built this with others? Invite them by email. Once they accept, they
        show as makers on this page and on their own maker profile. Only you can
        edit the launch.
      </p>
      {invites.length > 0 && (
        <ul className="co-maker-list">
          {invites.map((invite) => (
            <li key={invite.id}>
              <span>
                <strong>{invite.name ?? invite.email}</strong>
                {invite.name && <small>{invite.email}</small>}
              </span>
              <em className={invite.accepted ? "on" : undefined}>
                {invite.accepted ? "Maker" : "Invited"}
              </em>
              <button
                type="button"
                disabled={busy}
                onClick={() => void call(`/${invite.id}`, "DELETE")}
              >
                {invite.accepted ? "Remove" : "Cancel invite"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="co-maker-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await call("", "POST", { email })) setEmail("");
        }}
      >
        <input
          type="email"
          required
          aria-label="Co-maker’s email"
          placeholder="teammate@company.com"
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="product-tool-button" disabled={busy}>
          {busy ? "Sending…" : "Invite"}
        </button>
      </form>
      {error && (
        <p role="alert" className="co-maker-error">
          {error}
        </p>
      )}
    </section>
  );
}
