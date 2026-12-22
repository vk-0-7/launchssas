import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Nav } from "~/components/site/Nav";
import {
  existingMakerAudience,
  OFFER_GAP_DAYS,
  OFFER_LIMIT,
  offerCounts,
} from "~/server/directory-offers";
import { auth } from "~/lib/auth";
import { launchPlanName } from "~/config/pricing";
import {
  adminOverview,
  DIRECTORY_STATUSES,
  isAdmin,
  LAUNCH_FILTERS,
  listComments,
  listDirectoryRequests,
  listEmails,
  listLaunches,
  listReports,
  PAGE_SIZE,
  REPORT_STATUSES,
  type DirectoryStatus,
  type LaunchFilter,
} from "~/server/admin";
import {
  sendExistingOffersAction,
  closeReportAction,
  refundOrderAction,
  resolveTaskAction,
  siteModeAction,
  deleteCommentAction,
  directoryStatusAction,
  hideLaunchAction,
  markRefundedAction,
  refundLaunchAction,
  removeSamplesAction,
  restoreLaunchAction,
  retryEmailAction,
} from "./actions";
import { ConfirmSubmit } from "./ConfirmSubmit";
import {
  listOrderRefunds,
  listSites,
  listSubmissionTasks,
  revealLogin,
  SITE_MODES,
  SUBMISSION_FILTERS,
  submissionOverview,
} from "~/server/directory/admin";
import { AD_FILTERS, listAds } from "~/server/ads";
import "~/styles/admin.css";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

const TABS = {
  overview: "Overview",
  launches: "Launches",
  submissions: "Submissions",
  reports: "Reports",
  comments: "Comments",
  directories: "Directory requests",
  emails: "Emails",
  ads: "Ads",
} as const;
type Tab = keyof typeof TABS;
type Params = Record<string, string | undefined>;

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const when = (date: Date) => dateFormat.format(date) + " UTC";
const money = (cents: number) => "$" + (cents / 100).toFixed(2);

function href(params: Params) {
  const query = new URLSearchParams(
    Object.entries(params).filter(
      (entry): entry is [string, string] => !!entry[1],
    ),
  ).toString();
  return "/admin" + (query ? "?" + query : "");
}

function pick<T extends string>(
  value: string | undefined,
  options: readonly T[],
  fallback: T,
) {
  return options.includes(value as T) ? (value as T) : fallback;
}

function Back({ path }: { path: string }) {
  return <input type="hidden" name="back" value={path} />;
}

function Pages({
  total,
  page,
  params,
}: {
  total: number;
  page: number;
  params: Params;
}) {
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (last === 1) return <p className="admin-pages">{total} total</p>;
  return (
    <p className="admin-pages">
      {page > 1 && (
        <Link href={href({ ...params, page: String(page - 1) })}>← Newer</Link>
      )}
      <span>
        Page {page} of {last} · {total} total
      </span>
      {page < last && (
        <Link href={href({ ...params, page: String(page + 1) })}>Older →</Link>
      )}
    </p>
  );
}

function Search({
  tab,
  params,
  placeholder,
}: {
  tab: Tab;
  params: Params;
  placeholder: string;
}) {
  return (
    <form action="/admin" className="admin-toolbar">
      <input type="hidden" name="tab" value={tab} />
      {params.filter && (
        <input type="hidden" name="filter" value={params.filter} />
      )}
      <input
        type="search"
        name="q"
        defaultValue={params.q}
        placeholder={placeholder}
      />
      <button type="submit" className="admin-button">
        Search
      </button>
    </form>
  );
}

function launchStatus(row: { published: boolean; issue: string | null }) {
  if (row.published) return <span className="admin-badge green">Live</span>;
  switch (row.issue) {
    case "duplicate_after_payment":
      return <span className="admin-badge red">Needs refund</span>;
    case "refunding":
      return <span className="admin-badge orange">Refunding</span>;
    case "refunded":
      return <span className="admin-badge">Refunded</span>;
    case "removed_by_admin":
      return <span className="admin-badge red">Hidden</span>;
    case "checkout_failed":
      return <span className="admin-badge">Checkout failed</span>;
    default:
      return <span className="admin-badge orange">Awaiting payment</span>;
  }
}

async function Overview({ path }: { path: string }) {
  const [data, submissions] = await Promise.all([
    adminOverview(),
    submissionOverview(),
  ]);
  const stats: [label: string, value: number, link: string, alert?: boolean][] =
    [
      [
        "Submissions needing a person",
        submissions.needsManual,
        href({ tab: "submissions", filter: "needs_manual" }),
        submissions.needsManual > 0,
      ],
      [
        "Directory orders to refund",
        submissions.refunds,
        href({ tab: "submissions", filter: "refunds" }),
        submissions.refunds > 0,
      ],
      [
        "Open reports",
        data.openReports,
        href({ tab: "reports" }),
        data.openReports > 0,
      ],
      [
        "Need a refund",
        data.needsRefund,
        href({ tab: "launches", filter: "refund" }),
        data.needsRefund > 0,
      ],
      [
        "New directory requests",
        data.newRequests,
        href({ tab: "directories", filter: "new" }),
        data.newRequests > 0,
      ],
      [
        "Failed emails (7 days)",
        data.failedEmails,
        href({ tab: "emails", filter: "failed" }),
        data.failedEmails > 0,
      ],
      [
        "Launches this week",
        data.liveThisWeek,
        href({ tab: "launches", filter: "live" }),
      ],
      ["Live launches", data.live, href({ tab: "launches", filter: "live" })],
      [
        "Awaiting payment",
        data.awaitingPayment,
        href({ tab: "launches", filter: "awaiting" }),
      ],
      [
        "Hidden by admin",
        data.hidden,
        href({ tab: "launches", filter: "hidden" }),
      ],
      ["Comments (24 h)", data.comments24h, href({ tab: "comments" })],
      ["New users (7 days)", data.users7d, href({ tab: "overview" })],
    ];
  return (
    <>
      <div className="admin-stats">
        {stats.map(([label, value, link, alert]) => (
          <Link
            key={label}
            href={link}
            className={"admin-stat" + (alert ? " alert" : "")}
          >
            <strong>{value}</strong>
            <span>{label}</span>
          </Link>
        ))}
      </div>
      {data.samples > 0 && (
        <>
          <h2>Sample products</h2>
          <form action={removeSamplesAction} className="admin-toolbar">
            <Back path={path} />
            <span className="admin-sub">
              The homepage shows {data.samples} sample products and demo weeks
              until they’re removed.
            </span>
            <ConfirmSubmit
              tone="danger"
              confirm={`Remove all ${data.samples} sample products from the homepage? Real launches aren’t affected.`}
            >
              Remove sample products
            </ConfirmSubmit>
          </form>
        </>
      )}
      <h2>Recent admin activity</h2>
      <div className="admin-table-wrap">
        {data.actions.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Target</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {data.actions.map((action) => (
                <tr key={action.id}>
                  <td className="admin-muted">{when(action.createdAt)}</td>
                  <td>{action.admin?.email ?? "—"}</td>
                  <td>{action.action}</td>
                  <td className="admin-muted">{action.targetId}</td>
                  <td className="admin-comment">{action.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="admin-empty">Nothing yet.</p>
        )}
      </div>
    </>
  );
}

async function Launches({
  params,
  page,
  path,
}: {
  params: Params;
  page: number;
  path: string;
}) {
  const filters = Object.keys(LAUNCH_FILTERS) as LaunchFilter[];
  const filter = pick(params.filter, filters, "all");
  const q = params.q?.trim() ?? "";
  const { rows, total } = await listLaunches(filter, q, page);
  const labels: Record<LaunchFilter, string> = {
    all: "All",
    live: "Live",
    refund: "Needs refund",
    awaiting: "Awaiting payment",
    hidden: "Hidden",
    refunded: "Refunded",
    failed: "Checkout failed",
  };
  return (
    <>
      <div className="admin-toolbar">
        <Search
          tab="launches"
          params={{ ...params, filter }}
          placeholder="Name, website or id"
        />
        <nav className="admin-chips">
          {filters.map((value) => (
            <Link
              key={value}
              href={href({ tab: "launches", filter: value, q })}
              aria-current={value === filter}
            >
              {labels[value]}
            </Link>
          ))}
        </nav>
      </div>
      <div className="admin-table-wrap">
        {rows.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Launch</th>
                <th>Maker</th>
                <th>Plan</th>
                <th>Status</th>
                <th>Votes</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link href={"/products/" + row.id}>{row.name}</Link>
                    <div className="admin-muted">
                      <a
                        href={row.website}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {row.website}
                      </a>
                    </div>
                    <div className="admin-muted">{row.id}</div>
                  </td>
                  <td>
                    {row.user.name}
                    <div className="admin-muted">{row.user.email}</div>
                  </td>
                  <td>
                    {launchPlanName(row.plan)}
                    <div className="admin-muted">{money(row.total)}</div>
                  </td>
                  <td>
                    {launchStatus(row)}
                    {row.paymentId && (
                      <div className="admin-muted">Payment {row.paymentId}</div>
                    )}
                    {row.refundId && (
                      <div className="admin-muted">Refund {row.refundId}</div>
                    )}
                  </td>
                  <td>
                    ▲ {row._count.votes}
                    <div className="admin-muted">
                      {row._count.comments} comments
                    </div>
                  </td>
                  <td className="admin-muted">{when(row.createdAt)}</td>
                  <td>
                    <div className="admin-actions">
                      {row.published && (
                        <form action={hideLaunchAction}>
                          <Back path={path} />
                          <input type="hidden" name="id" value={row.id} />
                          <input
                            type="text"
                            name="note"
                            placeholder="Reason (emailed to the maker)"
                          />
                          <ConfirmSubmit
                            tone="danger"
                            confirm={`Hide ${row.name} from the site? You can restore it later.`}
                          >
                            Hide
                          </ConfirmSubmit>
                        </form>
                      )}
                      {row.issue === "removed_by_admin" && (
                        <form action={restoreLaunchAction}>
                          <Back path={path} />
                          <input type="hidden" name="id" value={row.id} />
                          <ConfirmSubmit
                            confirm={`Put ${row.name} back on the site?`}
                          >
                            Restore
                          </ConfirmSubmit>
                        </form>
                      )}
                      {!row.published &&
                        !row.refundId &&
                        row.total > 0 &&
                        row.issue !== "refunding" &&
                        row.paymentId && (
                          <form action={refundLaunchAction}>
                            <Back path={path} />
                            <input type="hidden" name="id" value={row.id} />
                            <input
                              type="text"
                              name="note"
                              placeholder="Reason (emailed to the maker)"
                            />
                            <ConfirmSubmit
                              tone="primary"
                              confirm={
                                (row.scheduledWeek &&
                                row.scheduledWeek <= new Date() &&
                                row.issue === "removed_by_admin"
                                  ? "This launch already went live, and the refund policy doesn’t refund live launches. "
                                  : "") +
                                (row.plan === "Bundle"
                                  ? "If its directory submissions have started, only the launch’s share is refunded. "
                                  : "") +
                                `Refund ${row.user.email} through Dodo? This can’t be undone.`
                              }
                            >
                              Refund
                            </ConfirmSubmit>
                          </form>
                        )}
                      {!row.published &&
                        !row.refundId &&
                        row.total > 0 &&
                        !row.paymentId &&
                        (row.issue === "duplicate_after_payment" ||
                          row.issue === "removed_by_admin") && (
                          <form action={markRefundedAction}>
                            <Back path={path} />
                            <input type="hidden" name="id" value={row.id} />
                            <input
                              type="text"
                              name="note"
                              placeholder="Note (emailed to the maker)"
                            />
                            <ConfirmSubmit confirm="Only do this after refunding the payment in the Dodo dashboard. Mark it refunded?">
                              Mark refunded
                            </ConfirmSubmit>
                          </form>
                        )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="admin-empty">No launches match.</p>
        )}
      </div>
      <Pages
        total={total}
        page={page}
        params={{ ...params, tab: "launches", filter }}
      />
    </>
  );
}

const REASON_LABELS: Record<string, string> = {
  spam: "Spam",
  inappropriate: "Inappropriate",
  broken: "Broken or misleading",
  other: "Other",
};

async function Reports({
  params,
  page,
  path,
}: {
  params: Params;
  page: number;
  path: string;
}) {
  const filter = pick(
    params.filter,
    [...REPORT_STATUSES, "all"] as const,
    "open",
  );
  const { rows, total } = await listReports(filter, page);
  return (
    <>
      <div className="admin-toolbar">
        <nav className="admin-chips">
          {([...REPORT_STATUSES, "all"] as const).map((value) => (
            <Link
              key={value}
              href={href({ tab: "reports", filter: value })}
              aria-current={value === filter}
            >
              {value[0]!.toUpperCase() + value.slice(1)}
            </Link>
          ))}
        </nav>
      </div>
      <div className="admin-table-wrap">
        {rows.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Reported</th>
                <th>Reason</th>
                <th>Reporter</th>
                <th>When</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="admin-comment">
                    {row.targetType === "launch" ? (
                      <>
                        <span className="admin-badge">Launch</span>{" "}
                        <Link href={"/products/" + row.product.id}>
                          {row.product.name}
                        </Link>
                        {!row.product.published && (
                          <div className="admin-muted">Not live</div>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="admin-badge">Comment</span>{" "}
                        {row.comment ? (
                          row.comment.body
                        ) : (
                          <span className="admin-muted">(deleted)</span>
                        )}
                        <div className="admin-muted">
                          on{" "}
                          <Link
                            href={`/products/${row.product.id}#comment-${row.targetId}`}
                          >
                            {row.product.name}
                          </Link>
                          {row.comment && <> by {row.comment.user.email}</>}
                        </div>
                      </>
                    )}
                  </td>
                  <td className="admin-comment">
                    <span className="admin-badge orange">
                      {REASON_LABELS[row.reason] ?? row.reason}
                    </span>
                    {row.details && <div>{row.details}</div>}
                  </td>
                  <td>{row.reporter.email}</td>
                  <td className="admin-muted">
                    {when(row.createdAt)}
                    {row.status !== "open" && <div>{row.status}</div>}
                  </td>
                  <td>
                    {row.status === "open" && (
                      <div className="admin-actions">
                        {row.targetType === "comment" && row.comment && (
                          <form action={deleteCommentAction}>
                            <Back path={path} />
                            <input
                              type="hidden"
                              name="id"
                              value={row.targetId}
                            />
                            <ConfirmSubmit
                              tone="danger"
                              confirm="Delete this comment and its replies? Its reports are resolved."
                            >
                              Delete comment
                            </ConfirmSubmit>
                          </form>
                        )}
                        {row.targetType === "launch" &&
                          row.product.published && (
                            <form action={hideLaunchAction}>
                              <Back path={path} />
                              <input
                                type="hidden"
                                name="id"
                                value={row.targetId}
                              />
                              <input
                                type="text"
                                name="note"
                                placeholder="Reason (emailed to the maker)"
                              />
                              <ConfirmSubmit
                                tone="danger"
                                confirm={`Hide ${row.product.name} from the site? Its reports are resolved.`}
                              >
                                Hide
                              </ConfirmSubmit>
                            </form>
                          )}
                        <form action={closeReportAction}>
                          <Back path={path} />
                          <input type="hidden" name="id" value={row.id} />
                          <input type="hidden" name="status" value="resolved" />
                          <ConfirmSubmit>Mark resolved</ConfirmSubmit>
                        </form>
                        <form action={closeReportAction}>
                          <Back path={path} />
                          <input type="hidden" name="id" value={row.id} />
                          <input
                            type="hidden"
                            name="status"
                            value="dismissed"
                          />
                          <ConfirmSubmit>Dismiss</ConfirmSubmit>
                        </form>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="admin-empty">
            {filter === "open" ? "No open reports." : "No reports."}
          </p>
        )}
      </div>
      <Pages
        total={total}
        page={page}
        params={{ ...params, tab: "reports", filter }}
      />
    </>
  );
}

async function Comments({
  params,
  page,
  path,
}: {
  params: Params;
  page: number;
  path: string;
}) {
  const q = params.q?.trim() ?? "";
  const { rows, total } = await listComments(q, page);
  return (
    <>
      <Search
        tab="comments"
        params={params}
        placeholder="Text, author email or product"
      />
      <div className="admin-table-wrap">
        {rows.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Comment</th>
                <th>Author</th>
                <th>Product</th>
                <th>Posted</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="admin-comment">
                    {row.parentId && <span className="admin-badge">Reply</span>}{" "}
                    {row.body}
                    {row._count.replies > 0 && (
                      <div className="admin-muted">
                        {row._count.replies} replies
                      </div>
                    )}
                  </td>
                  <td>
                    {row.user.name}
                    <div className="admin-muted">{row.user.email}</div>
                  </td>
                  <td>
                    <Link
                      href={`/products/${row.product.id}#comment-${row.id}`}
                    >
                      {row.product.name}
                    </Link>
                  </td>
                  <td className="admin-muted">{when(row.createdAt)}</td>
                  <td>
                    <form action={deleteCommentAction}>
                      <Back path={path} />
                      <input type="hidden" name="id" value={row.id} />
                      <ConfirmSubmit
                        tone="danger"
                        confirm={
                          row._count.replies
                            ? `Delete this comment and its ${row._count.replies} replies?`
                            : "Delete this comment?"
                        }
                      >
                        Delete
                      </ConfirmSubmit>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="admin-empty">No comments match.</p>
        )}
      </div>
      <Pages
        total={total}
        page={page}
        params={{ ...params, tab: "comments" }}
      />
    </>
  );
}

const STATUS_LABELS: Record<DirectoryStatus, string> = {
  new: "New",
  in_progress: "In progress",
  done: "Done",
  rejected: "Rejected",
};
const STATUS_TONE: Record<DirectoryStatus, string> = {
  new: "orange",
  in_progress: "orange",
  done: "green",
  rejected: "",
};

async function Directories({
  params,
  page,
  path,
}: {
  params: Params;
  page: number;
  path: string;
}) {
  const filter = pick(
    params.filter,
    ["all", ...DIRECTORY_STATUSES] as const,
    "new",
  );
  const q = params.q?.trim() ?? "";
  const { rows, total } = await listDirectoryRequests(filter, q, page);
  return (
    <>
      <div className="admin-toolbar">
        <Search
          tab="directories"
          params={{ ...params, filter }}
          placeholder="Product, website, email or directory"
        />
        <nav className="admin-chips">
          {(["new", "in_progress", "done", "rejected", "all"] as const).map(
            (value) => (
              <Link
                key={value}
                href={href({ tab: "directories", filter: value, q })}
                aria-current={value === filter}
              >
                {value === "all" ? "All" : STATUS_LABELS[value]}
              </Link>
            ),
          )}
        </nav>
      </div>
      <div className="admin-table-wrap">
        {rows.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Requester</th>
                <th>Directory</th>
                <th>Status</th>
                <th>Received</th>
                <th>Update</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const status = pick(row.status, DIRECTORY_STATUSES, "new");
                return (
                  <tr key={row.id}>
                    <td>
                      {row.productName}
                      <div className="admin-muted">
                        <a
                          href={row.website}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          {row.website}
                        </a>
                      </div>
                    </td>
                    <td>
                      <a href={"mailto:" + row.email}>{row.email}</a>
                    </td>
                    <td>
                      {row.directorySlug || (
                        <span className="admin-muted">All directories</span>
                      )}
                    </td>
                    <td>
                      <span className={"admin-badge " + STATUS_TONE[status]}>
                        {STATUS_LABELS[status]}
                      </span>
                      {row.handledAt && (
                        <div className="admin-muted">{when(row.handledAt)}</div>
                      )}
                    </td>
                    <td className="admin-muted">{when(row.createdAt)}</td>
                    <td>
                      <form
                        action={directoryStatusAction}
                        className="admin-actions"
                      >
                        <Back path={path} />
                        <input type="hidden" name="id" value={row.id} />
                        <div style={{ display: "flex", gap: 6 }}>
                          <select
                            name="status"
                            defaultValue={status}
                            aria-label="Status"
                          >
                            {DIRECTORY_STATUSES.map((value) => (
                              <option key={value} value={value}>
                                {STATUS_LABELS[value]}
                              </option>
                            ))}
                          </select>
                          <ConfirmSubmit>Save</ConfirmSubmit>
                        </div>
                        <input
                          type="text"
                          name="note"
                          defaultValue={row.note ?? ""}
                          placeholder="Note for the requester (listing URLs, reason…)"
                        />
                        <label className="admin-muted">
                          <input type="checkbox" name="notify" defaultChecked />{" "}
                          Email the requester when marked Done or Rejected
                        </label>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="admin-empty">No requests match.</p>
        )}
      </div>
      <Pages
        total={total}
        page={page}
        params={{ ...params, tab: "directories", filter }}
      />
    </>
  );
}

async function Ads({ params, page }: { params: Params; page: number }) {
  const filter = pick(params.filter, AD_FILTERS, "running");
  const { rows, total } = await listAds(filter, page, PAGE_SIZE);
  const ctr = (clicks: number, views: number) =>
    views ? ((clicks / views) * 100).toFixed(1) + "%" : "—";
  return (
    <>
      <div className="admin-toolbar">
        <nav className="admin-chips">
          {AD_FILTERS.map((value) => (
            <Link
              key={value}
              href={href({ tab: "ads", filter: value })}
              aria-current={value === filter}
            >
              {value === "running" ? "Running now" : "All"}
            </Link>
          ))}
        </nav>
      </div>
      <div className="admin-table-wrap">
        {rows.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Ad</th>
                <th>Advertiser</th>
                <th>Status</th>
                <th>Views</th>
                <th>Clicks</th>
                <th>Click-through</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.name}
                    <div className="admin-muted">
                      <a
                        href={row.website}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {row.website}
                      </a>
                    </div>
                    <div className="admin-muted">
                      {row.slot === "right" ? "Right" : "Left"} sidebar
                      {row.editedAt && ` · edited ${when(row.editedAt)}`}
                    </div>
                  </td>
                  <td>{row.email}</td>
                  <td>
                    {row.status.replaceAll("_", " ")}
                    {row.paidUntil && (
                      <div className="admin-muted">
                        Paid until {when(row.paidUntil)}
                      </div>
                    )}
                  </td>
                  <td>
                    {row.stats.views.toLocaleString("en-US")}
                    <div className="admin-muted">
                      {row.stats.week.views} in 7 days
                    </div>
                  </td>
                  <td>
                    {row.stats.clicks.toLocaleString("en-US")}
                    <div className="admin-muted">
                      {row.stats.week.clicks} in 7 days
                    </div>
                  </td>
                  <td>{ctr(row.stats.clicks, row.stats.views)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="admin-empty">
            {filter === "running" ? "No ads are running." : "No ads yet."}
          </p>
        )}
      </div>
      <Pages total={total} page={page} params={{ ...params, tab: "ads" }} />
    </>
  );
}

async function Emails({
  params,
  page,
  path,
}: {
  params: Params;
  page: number;
  path: string;
}) {
  const filter = pick(params.filter, ["failed", "all"] as const, "failed");
  const [{ rows, total, counts }, audience, offers] = await Promise.all([
    listEmails(filter, page),
    existingMakerAudience(),
    offerCounts(),
  ]);
  return (
    <>
      <section className="admin-offers">
        <h2>Directory offer emails</h2>
        <p className="admin-muted">
          Sent automatically a day after a launch goes live and a day after a
          free order finishes. At most {OFFER_LIMIT} per person,{" "}
          {OFFER_GAP_DAYS} days apart, never to anyone who has paid for
          directories, and anyone can turn them off. Sent so far: {offers.sent}{" "}
          · waiting: {offers.pending} · skipped: {offers.skipped}.
        </p>
        <p>
          Preview:{" "}
          <a href="/api/admin/offer-preview?trigger=launch" target="_blank">
            after a launch
          </a>{" "}
          ·{" "}
          <a href="/api/admin/offer-preview?trigger=free_done" target="_blank">
            after free directories
          </a>{" "}
          ·{" "}
          <a href="/api/admin/offer-preview?trigger=existing" target="_blank">
            to existing makers
          </a>
        </p>
        <form action={sendExistingOffersAction} className="admin-toolbar">
          <Back path={path} />
          {audience.length ? (
            <ConfirmSubmit
              tone="primary"
              confirm={`Send the directory offer to ${audience.length} maker${audience.length === 1 ? "" : "s"} now? Each person gets it once.`}
            >
              Send to {audience.length} existing maker
              {audience.length === 1 ? "" : "s"}
            </ConfirmSubmit>
          ) : (
            <span className="admin-muted">
              No existing makers left to send the one-time offer to.
            </span>
          )}
        </form>
      </section>
      <div className="admin-toolbar">
        <nav className="admin-chips">
          <Link
            href={href({ tab: "emails", filter: "failed" })}
            aria-current={filter === "failed"}
          >
            Failed
          </Link>
          <Link
            href={href({ tab: "emails", filter: "all" })}
            aria-current={filter === "all"}
          >
            All
          </Link>
        </nav>
        <span className="admin-sub">
          Last 7 days: {counts.sent ?? 0} sent · {counts.skipped ?? 0} skipped ·{" "}
          {counts.failed ?? 0} failed ·{" "}
          {(counts.pending ?? 0) + (counts.sending ?? 0)} queued
        </span>
      </div>
      <div className="admin-table-wrap">
        {rows.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>To</th>
                <th>Product</th>
                <th>Status</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.kind}</td>
                  <td>{row.user?.email ?? row.toEmail}</td>
                  <td>
                    {row.product ? (
                      <Link href={"/products/" + row.product.id}>
                        {row.product.name}
                      </Link>
                    ) : (
                      <span className="admin-muted">—</span>
                    )}
                  </td>
                  <td>
                    <span
                      className={
                        "admin-badge " +
                        (row.status === "sent"
                          ? "green"
                          : row.status === "failed"
                            ? "red"
                            : "")
                      }
                    >
                      {row.status}
                    </span>
                    {row.error && (
                      <div className="admin-muted admin-comment">
                        {row.error}
                      </div>
                    )}
                    <div className="admin-muted">{row.attempts} attempts</div>
                  </td>
                  <td className="admin-muted">
                    {when(row.createdAt)}
                    {row.sentAt && <div>Sent {when(row.sentAt)}</div>}
                  </td>
                  <td>
                    {row.status === "failed" && (
                      <form action={retryEmailAction}>
                        <Back path={path} />
                        <input type="hidden" name="id" value={row.id} />
                        <ConfirmSubmit>Retry</ConfirmSubmit>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="admin-empty">
            {filter === "failed" ? "No failed emails." : "No emails yet."}
          </p>
        )}
      </div>
      <Pages
        total={total}
        page={page}
        params={{ ...params, tab: "emails", filter }}
      />
    </>
  );
}

const TASK_LABELS: Record<string, string> = {
  needs_manual: "Needs a person",
  running: "Running",
  queued: "Queued",
  submitted: "In review",
  live: "Live",
  failed: "Couldn’t list",
  replaced: "Swapped for another",
};

async function Submissions({
  params,
  page,
  path,
  reveal,
  adminId,
}: {
  params: Params;
  page: number;
  path: string;
  reveal?: string;
  adminId: string;
}) {
  const filter = pick(
    params.filter,
    [...SUBMISSION_FILTERS, "sites", "refunds"] as const,
    "needs_manual",
  );
  const chips = (
    <nav className="admin-chips">
      {([...SUBMISSION_FILTERS, "sites", "refunds"] as const).map((value) => (
        <Link
          key={value}
          href={href({ tab: "submissions", filter: value })}
          aria-current={value === filter}
        >
          {value === "sites"
            ? "Directory list"
            : value === "refunds"
              ? "Order refunds"
              : TASK_LABELS[value]}
        </Link>
      ))}
    </nav>
  );
  if (filter === "refunds") {
    const orders = await listOrderRefunds(params.q);
    return (
      <>
        <div className="admin-toolbar">
          {chips}
          <Search
            tab="submissions"
            params={{ ...params, filter }}
            placeholder="Find any order: id, website or email"
          />
        </div>
        <p className="admin-muted">
          The refund policy: in full before submissions start, the missed share
          once an order finishes short. Bundles refund only their directory part
          here.
        </p>
        <div className="admin-table-wrap">
          {orders.length ? (
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Paid</th>
                  <th>Delivered</th>
                  <th>Owed</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      {order.name}
                      <div className="admin-muted">{order.website}</div>
                      <div className="admin-muted">{order.id}</div>
                    </td>
                    <td>{order.user.email}</td>
                    <td>
                      {money(order.paidCents)}
                      {order.bundled && (
                        <div className="admin-muted">
                          Directory part of a bundle
                        </div>
                      )}
                      {order.refundedCents > 0 && (
                        <div className="admin-muted">
                          {money(order.refundedCents)} refunded
                        </div>
                      )}
                    </td>
                    <td>
                      {order.delivered} / {order.directoryLimit}
                      <div className="admin-muted">
                        {order.completedAt
                          ? "Finished"
                          : order.started
                            ? "In progress"
                            : "Not started"}
                      </div>
                    </td>
                    <td>
                      {order.quote.kind === "none"
                        ? "—"
                        : money(order.quote.cents)}
                      <div className="admin-muted">{order.quote.why}</div>
                    </td>
                    <td>
                      {order.quote.kind !== "none" && (
                        <div className="admin-actions">
                          <form action={refundOrderAction}>
                            <Back path={path} />
                            <input type="hidden" name="id" value={order.id} />
                            <ConfirmSubmit
                              tone="danger"
                              confirm={`Refund ${money(order.quote.cents)} to ${order.user.email} through Dodo? This can’t be undone.`}
                            >
                              Refund {money(order.quote.cents)}
                            </ConfirmSubmit>
                          </form>
                          <form action={refundOrderAction}>
                            <Back path={path} />
                            <input type="hidden" name="id" value={order.id} />
                            <input type="hidden" name="manual" value="1" />
                            <ConfirmSubmit
                              confirm={`Only do this after refunding ${money(order.quote.cents)} in the Dodo dashboard. Mark it refunded?`}
                            >
                              Mark refunded
                            </ConfirmSubmit>
                          </form>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="admin-empty">
              {params.q
                ? "No paid orders match."
                : "No orders are owed a refund."}
            </p>
          )}
        </div>
      </>
    );
  }
  if (filter === "sites") {
    const q = params.q?.trim() ?? "";
    const { rows, total } = await listSites(q, page);
    return (
      <>
        <div className="admin-toolbar">
          {chips}
          <Search
            tab="submissions"
            params={params}
            placeholder="Domain or name"
          />
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Directory</th>
                <th>Mode</th>
                <th>Results</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((site) => (
                <tr key={site.domain}>
                  <td>
                    <a
                      href={`https://${site.domain}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {site.name}
                    </a>
                    <div className="admin-muted">
                      {site.domain} ·{" "}
                      {site.access === "open" ? "public form" : "needs account"}
                    </div>
                  </td>
                  <td>
                    <span
                      className={
                        "admin-badge" +
                        (site.mode === "auto"
                          ? " green"
                          : site.mode === "manual"
                            ? " orange"
                            : "")
                      }
                    >
                      {site.mode}
                    </span>
                    {site.reason && (
                      <div className="admin-muted">{site.reason}</div>
                    )}
                    {site.modeOverride && (
                      <div className="admin-muted">set by admin</div>
                    )}
                  </td>
                  <td className="admin-muted">
                    {site.successes} ok · {site.failures} failed
                  </td>
                  <td>
                    <form action={siteModeAction} className="admin-actions">
                      <Back path={path} />
                      <input type="hidden" name="domain" value={site.domain} />
                      <select name="mode" defaultValue={site.mode}>
                        {SITE_MODES.map((mode) => (
                          <option key={mode}>{mode}</option>
                        ))}
                      </select>
                      <input
                        name="notes"
                        defaultValue={site.notes ?? ""}
                        placeholder="Hint for the agent"
                      />
                      <button className="admin-button">Save</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pages
          total={total}
          page={page}
          params={{ ...params, tab: "submissions", filter }}
        />
      </>
    );
  }
  const q = params.q?.trim() ?? "";
  const { rows, total } = await listSubmissionTasks(filter, page, q);
  const login =
    reveal && rows.some((row) => row.id === reveal)
      ? await revealLogin(adminId, reveal)
      : null;
  return (
    <>
      <div className="admin-toolbar">
        {chips}
        <Search
          tab="submissions"
          params={params}
          placeholder="Product, website or directory"
        />
      </div>
      {filter === "needs_manual" && (
        <p className="admin-muted">
          Directories behind a CAPTCHA are swapped for another directory
          automatically, so nothing new waits here. Older ones can still be{" "}
          <Link href="/admin/assist">solved from any device</Link> or finished
          by hand below.
        </p>
      )}
      <div className="admin-table-wrap">
        {rows.length ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Directory</th>
                <th>Product</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const details = row.order.details as Record<string, string>;
                const steps = Array.isArray(row.log)
                  ? (row.log as string[])
                  : [];
                return (
                  <tr key={row.id}>
                    <td>
                      <a
                        href={`https://${row.siteDomain}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {row.site?.name ?? row.siteDomain}
                      </a>
                      <div className="admin-muted">
                        {row.siteDomain}
                        {row.site?.access === "account" && " · needs account"}
                      </div>
                    </td>
                    <td className="admin-comment">
                      <strong>{row.order.name}</strong> · {row.order.user.email}
                      <details>
                        <summary>Details to copy</summary>
                        <dl className="admin-copy">
                          <dt>Website</dt>
                          <dd>
                            {row.order.website}?utm_source=
                            {row.siteDomain.replace(/\./g, "-")}
                            &utm_medium=directory&utm_campaign=launch
                          </dd>
                          <dt>Tagline</dt>
                          <dd>{row.order.tagline}</dd>
                          <dt>Category</dt>
                          <dd>{row.order.category}</dd>
                          {details.pricing && (
                            <>
                              <dt>Pricing</dt>
                              <dd>{details.pricing}</dd>
                            </>
                          )}
                          {details.makerName && (
                            <>
                              <dt>Maker</dt>
                              <dd>{details.makerName}</dd>
                            </>
                          )}
                          {details.phone && (
                            <>
                              <dt>Phone</dt>
                              <dd>{details.phone}</dd>
                            </>
                          )}
                          {details.address && (
                            <>
                              <dt>Address</dt>
                              <dd>{details.address}</dd>
                            </>
                          )}
                          <dt>Listing email</dt>
                          <dd>{row.listingEmail ?? "not set up yet"}</dd>
                          <dt>Description</dt>
                          <dd>{row.order.description}</dd>
                        </dl>
                        <a
                          href={`/api/admin/directory-orders/${row.order.id}/logo`}
                        >
                          Download logo
                        </a>
                      </details>
                      {login && reveal === row.id && (
                        <p className="admin-login">
                          {login.email ? (
                            <>
                              Login: {login.email} /{" "}
                              <code>{login.password ?? "(unreadable)"}</code>
                            </>
                          ) : (
                            "The agent didn’t create an account here."
                          )}
                        </p>
                      )}
                    </td>
                    <td className="admin-comment">
                      <span className="admin-badge orange">
                        {TASK_LABELS[row.status] ?? row.status}
                      </span>
                      {row.reason && <div>{row.reason}</div>}
                      {row.status === "needs_manual" &&
                        row.reason === "human_check" && (
                          <div className="admin-muted">
                            Waits for a person ·{" "}
                            <Link href={`/admin/assist/${row.id}`}>Solve</Link>
                          </div>
                        )}
                      {row.listingUrl && (
                        <div>
                          <a
                            href={row.listingUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Listing ↗
                          </a>
                        </div>
                      )}
                      <div className="admin-muted">
                        {when(row.updatedAt)} · {row.attempts}{" "}
                        {row.attempts === 1 ? "try" : "tries"}
                      </div>
                      {steps.length > 0 && (
                        <details>
                          <summary>Agent log</summary>
                          <ol className="admin-log">
                            {steps.map((step, index) => (
                              <li key={index}>{step}</li>
                            ))}
                          </ol>
                        </details>
                      )}
                      {row.proof && (
                        <details>
                          <summary>Screenshot</summary>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/admin/proof/${row.id}`}
                            loading="lazy"
                            alt="The page after the agent's last step"
                            className="admin-proof"
                          />
                        </details>
                      )}
                    </td>
                    <td>
                      {row.status !== "running" && (
                        <form
                          action={resolveTaskAction}
                          className="admin-actions admin-resolve"
                        >
                          <Back path={path} />
                          <input type="hidden" name="id" value={row.id} />
                          <input
                            name="listingUrl"
                            placeholder="Listing URL"
                            defaultValue={row.listingUrl ?? ""}
                          />
                          <input name="note" placeholder="Note (optional)" />
                          <select
                            name="action"
                            aria-label="Action"
                            defaultValue="submitted"
                          >
                            <option value="submitted">
                              Mark submitted (in review)
                            </option>
                            <option value="live">Mark live (needs URL)</option>
                            <option value="retry">
                              Send back to the agent
                            </option>
                            <option value="failed">Couldn’t list</option>
                            <option value="skip">Skip</option>
                          </select>
                          <button className="admin-button">Apply</button>
                        </form>
                      )}
                      {row.site?.access === "account" && reveal !== row.id && (
                        <Link
                          className="admin-muted"
                          href={href({
                            ...params,
                            tab: "submissions",
                            reveal: row.id,
                          })}
                        >
                          Show login (logged)
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="admin-empty">Nothing here.</p>
        )}
      </div>
      <Pages
        total={total}
        page={page}
        params={{ ...params, tab: "submissions", filter }}
      />
    </>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user) redirect("/sign-in?returnTo=%2Fadmin");
  if (!isAdmin(user)) notFound();

  const raw = await searchParams;
  const params: Params = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );
  const tab = pick(params.tab, Object.keys(TABS) as Tab[], "overview");
  const page = Math.max(
    1,
    Math.min(1000, Number.parseInt(params.page ?? "1", 10) || 1),
  );
  const { notice, ok, reveal, ...view } = params;
  const path = href({ ...view, tab });

  return (
    <main className="lms-page min-h-screen">
      <Nav />
      <div className="admin">
        <h1>Admin</h1>
        <p className="admin-sub">
          Signed in as {user.email}. Every action here is logged.
        </p>
        <nav className="admin-tabs">
          {(Object.keys(TABS) as Tab[]).map((value) => (
            <Link
              key={value}
              href={href({ tab: value })}
              aria-current={value === tab ? "page" : undefined}
            >
              {TABS[value]}
            </Link>
          ))}
          <Link href="/admin/blog">Blog</Link>
        </nav>
        {notice && (
          <p
            className={"admin-notice" + (ok === "1" ? "" : " error")}
            role="status"
          >
            {notice}
          </p>
        )}
        {tab === "overview" && <Overview path={path} />}
        {tab === "launches" && (
          <Launches params={view} page={page} path={path} />
        )}
        {tab === "submissions" && (
          <Submissions
            params={view}
            page={page}
            path={path}
            reveal={reveal}
            adminId={user.id}
          />
        )}
        {tab === "reports" && <Reports params={view} page={page} path={path} />}
        {tab === "comments" && (
          <Comments params={view} page={page} path={path} />
        )}
        {tab === "directories" && (
          <Directories params={view} page={page} path={path} />
        )}
        {tab === "emails" && <Emails params={view} page={page} path={path} />}
        {tab === "ads" && <Ads params={view} page={page} />}
      </div>
    </main>
  );
}
