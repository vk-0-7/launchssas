"use client";
import { useEffect, useRef, useState } from "react";
import {
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiCheckLine,
  RiDownload2Line,
  RiExpandUpDownLine,
  RiExternalLinkLine,
  RiImageLine,
  RiLinkM,
  RiSearchLine,
} from "react-icons/ri";
import { GROUPS, type OrderTask, type TaskGroup } from "~/lib/order-view";
import { StatusPill } from "./StatusPill";

const PAGE = 50;
const RANK: Record<TaskGroup, number> = {
  live: 0,
  review: 1,
  progress: 2,
  failed: 3,
};
type Sort = "site" | "status" | "date";
const dateOf = (task: OrderTask) =>
  task.liveAt ?? task.submittedAt ?? task.updatedAt;

export function OrderListings({
  orderId,
  tasks,
  status,
  onStatus,
  onCsv,
  timeZone,
}: {
  orderId: string;
  tasks: OrderTask[];
  status: "" | TaskGroup;
  onStatus: (status: "" | TaskGroup) => void;
  onCsv: () => void;
  timeZone?: string;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [sort, setSort] = useState<{ by: Sort; down: boolean }>({
    by: "status",
    down: false,
  });
  const [shown, setShown] = useState(PAGE);
  const [proof, setProof] = useState<OrderTask | null>(null);
  const [copied, setCopied] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (proof) dialog.current?.showModal();
  }, [proof]);

  const day = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone,
  });
  const search = query.trim().toLowerCase();
  const rows = tasks
    .filter(
      (task) =>
        (!status || task.group === status) &&
        (!kind || task.account === (kind === "account")) &&
        (!search ||
          `${task.site} ${task.domain}`.toLowerCase().includes(search)),
    )
    .sort((a, b) => {
      const newest = dateOf(b).localeCompare(dateOf(a));
      const order =
        sort.by === "site"
          ? a.site.localeCompare(b.site)
          : sort.by === "date"
            ? newest
            : RANK[a.group] - RANK[b.group] ||
              Number(b.running) - Number(a.running) ||
              newest;
      return (sort.down ? -order : order) || a.site.localeCompare(b.site);
    });

  const heading = (by: Sort, label: string) => (
    <th
      scope="col"
      aria-sort={
        sort.by === by ? (sort.down ? "descending" : "ascending") : undefined
      }
    >
      <button
        type="button"
        onClick={() => setSort({ by, down: sort.by === by && !sort.down })}
      >
        {label}
        {sort.by !== by ? (
          <RiExpandUpDownLine />
        ) : sort.down ? (
          <RiArrowDownSLine />
        ) : (
          <RiArrowUpSLine />
        )}
      </button>
    </th>
  );

  return (
    <>
      <div className="od-filters">
        <label className="od-search">
          <RiSearchLine aria-hidden="true" />
          <input
            type="search"
            aria-label="Search directories"
            placeholder="Search directories"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => onStatus(e.target.value as "" | TaskGroup)}
        >
          <option value="">All statuses</option>
          {GROUPS.map((group) => (
            <option key={group.key} value={group.key}>
              {group.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Kind"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="">All kinds</option>
          <option value="open">Open forms</option>
          <option value="account">Account sites</option>
        </select>
        <button type="button" className="od-button" onClick={onCsv}>
          <RiDownload2Line /> CSV
        </button>
      </div>
      <table className="od-listings">
        <thead>
          <tr>
            {heading("site", "Directory")}
            {heading("status", "Status")}
            <th scope="col">Proof</th>
            {heading("date", "Date")}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, shown).map((task) => {
            const link = task.listingUrl ?? `https://${task.domain}`;
            return (
              <tr key={task.id}>
                <th scope="row">
                  <div className="od-site">
                    <span className="od-site-mark" aria-hidden="true">
                      {task.site.replace(/[^a-z0-9]/gi, "").charAt(0) || "·"}
                    </span>
                    <div>
                      {task.site}
                      <small>
                        {task.domain}
                        {task.reason && ` · ${task.reason}`}
                      </small>
                    </div>
                  </div>
                </th>
                <td>
                  <StatusPill task={task} />
                </td>
                <td>
                  <div className="od-proof">
                    {task.listingUrl && (
                      <a
                        className="od-listing-link"
                        href={task.listingUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <RiExternalLinkLine /> View listing
                      </a>
                    )}
                    {task.proof && (
                      <button
                        type="button"
                        className="od-button"
                        onClick={() => setProof(task)}
                      >
                        <RiImageLine /> Proof
                      </button>
                    )}
                    {(task.group === "live" || task.group === "review") && (
                      <button
                        type="button"
                        className="od-icon-button"
                        aria-label={`Copy link to ${task.site}`}
                        title={
                          task.listingUrl
                            ? "Copy listing link"
                            : "Copy directory link"
                        }
                        onClick={() =>
                          void navigator.clipboard
                            .writeText(link)
                            .then(() => setCopied(task.id))
                            .catch(() => undefined)
                        }
                      >
                        {copied === task.id ? <RiCheckLine /> : <RiLinkM />}
                      </button>
                    )}
                  </div>
                </td>
                <td>
                  {task.group === "progress"
                    ? "–"
                    : day.format(new Date(dateOf(task)))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length && (
        <p className="od-empty">
          {tasks.length ? "No directories match." : "Nothing here yet."}
        </p>
      )}
      {rows.length > shown && (
        <button
          type="button"
          className="od-more"
          onClick={() => setShown(shown + PAGE)}
        >
          Show {Math.min(PAGE, rows.length - shown)} more of {rows.length}
        </button>
      )}
      {proof && (
        <dialog
          ref={dialog}
          className="od-dialog"
          aria-label={`Proof for ${proof.site}`}
          onClose={() => setProof(null)}
          onClick={(e) =>
            e.target === e.currentTarget && e.currentTarget.close()
          }
        >
          <div>
            <div className="od-head">
              <h2>{proof.site}</h2>
              <button
                type="button"
                className="od-button"
                onClick={() => dialog.current?.close()}
              >
                Close
              </button>
            </div>
            <p>The page right after we submitted your product.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/directories/order/${orderId}/proof/${proof.id}`}
              alt={`${proof.site} after submitting`}
            />
          </div>
        </dialog>
      )}
    </>
  );
}
