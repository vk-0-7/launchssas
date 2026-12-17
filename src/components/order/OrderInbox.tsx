"use client";
import { useState } from "react";
import { RiCheckLine, RiMailSendLine } from "react-icons/ri";
import type { MailKind } from "~/lib/directory-mail";
import { ago, type OrderMail } from "~/lib/order-view";

const FILTERS: ["" | MailKind, string][] = [
  ["", "All"],
  ["reply", "Needs a reply"],
  ["decision", "Decisions"],
  ["verification", "Verification"],
  ["other", "Other"],
];

function Tag({ mail }: { mail: OrderMail }) {
  if (mail.kind === "decision")
    return mail.approved ? (
      <span className="od-pill" data-tone="live">
        <RiCheckLine /> Approved
      </span>
    ) : (
      <span className="od-pill" data-tone="failed">
        Not accepted
      </span>
    );
  if (mail.kind === "reply")
    return (
      <span className="od-pill" data-tone="wait">
        Needs a reply
      </span>
    );
  if (mail.kind === "verification")
    return (
      <span className="od-pill" data-tone="progress">
        {mail.handled && <RiCheckLine />}
        {mail.handled ? "Handled for you" : "Verification"}
      </span>
    );
  return (
    <span className="od-pill" data-tone="progress">
      Other
    </span>
  );
}

export function OrderInbox({
  mail,
  total,
  filter,
  onFilter,
  now,
}: {
  mail: OrderMail[];
  total: number;
  filter: "" | MailKind;
  onFilter: (filter: "" | MailKind) => void;
  now: number;
}) {
  const [open, setOpen] = useState("");
  const shown = mail.filter((item) => !filter || item.kind === filter);
  return (
    <div className="od-tab">
      <div className="od-segments" role="group" aria-label="Filter mail">
        {FILTERS.map(([key, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={filter === key}
            onClick={() => onFilter(key)}
          >
            {label}{" "}
            <span>
              {key
                ? mail.filter((item) => item.kind === key).length
                : mail.length}
            </span>
          </button>
        ))}
      </div>
      <p className="od-muted">
        Directories write to your listing inbox. Verification links are opened
        for you. Mail is kept for 14 days
        {total > mail.length && `; the latest ${mail.length} are shown`}.
      </p>
      <ul className="od-mail">
        {shown.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-expanded={open === item.id}
              onClick={() => setOpen(open === item.id ? "" : item.id)}
            >
              <strong>{item.subject}</strong>
              <time dateTime={item.receivedAt}>
                {ago(item.receivedAt, now)}
              </time>
              <small>
                {item.site && `${item.site} · `}
                {item.from}
              </small>
              <Tag mail={item} />
            </button>
            {open === item.id && (
              <div className="od-mail-body">
                <p>{item.text || "This email has no text."}</p>
                {item.kind === "reply" && (
                  <a
                    className="od-button"
                    href={`mailto:${encodeURIComponent(item.from).replace("%40", "@")}?subject=${encodeURIComponent("Re: " + item.subject)}`}
                  >
                    <RiMailSendLine /> Reply from your email
                  </a>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {!shown.length && (
        <p className="od-empty">
          {mail.length
            ? "No mail of this kind."
            : "No mail from directories yet."}
        </p>
      )}
    </div>
  );
}
