"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  RiArrowLeftLine,
  RiAtLine,
  RiCheckLine,
  RiInboxLine,
  RiLoader4Line,
  RiLogoutBoxRLine,
  RiPhoneLine,
  RiQuestionAnswerLine,
  RiSendPlaneLine,
  RiTimeLine,
} from "react-icons/ri";
import { siteConfig } from "~/config/site";
import { authClient } from "~/lib/auth-client";
import { csv } from "~/lib/csv";
import type { MailKind } from "~/lib/directory-mail";
import {
  ago,
  DAY,
  duration,
  GROUPS,
  type OrderView,
  type TaskGroup,
} from "~/lib/order-view";
import { BusinessDetails } from "./BusinessDetails";
import { CompanyEmail } from "./CompanyEmail";
import { OrderChart } from "./OrderChart";
import { OrderInbox } from "./OrderInbox";
import { OrderListings } from "./OrderListings";
import { OrderReport } from "./OrderReport";
import { PaymentPending } from "./PaymentPending";
import { UpgradeOffer } from "./UpgradeOffer";
import "~/styles/order.css";

const TABS = [
  ["listings", "Listings"],
  ["inbox", "Inbox"],
  ["email", "Company email"],
  ["details", "Business details"],
  ["report", "Final report"],
] as const;
type Tab = (typeof TABS)[number][0];
const HOUR = DAY / 24;

export function OrderDashboard({
  order,
  upgrading = false,
}: {
  order: OrderView;
  /** Back from paying for a plan; the payment may not be applied yet. */
  upgrading?: boolean;
}) {
  const router = useRouter();
  const { tasks, inbox } = order;
  const paid = order.status === "paid";
  const finished = !!order.completedAt;
  const running = paid && !finished;
  const unverified = running && inbox.status !== "verified";
  // A free order only uses open forms, so it needs no email.
  const needEmail = running
    ? tasks.filter((task) => task.needsEmail).length
    : 0;
  // Nothing more can be submitted until the customer connects an email.
  const waiting =
    needEmail > 0 &&
    needEmail === tasks.filter((task) => task.group === "progress").length;
  const current = running ? tasks.find((task) => task.running) : undefined;
  // Nothing tried yet: the order is still waiting its turn.
  const queued =
    running &&
    !waiting &&
    tasks.every((task) => task.stage === "queued" || task.needsEmail);
  const [tab, setTab] = useState<Tab>(waiting ? "email" : "listings");
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [status, setStatus] = useState<"" | TaskGroup>("");
  const [mailFilter, setMailFilter] = useState<"" | MailKind>("");
  // The server renders in UTC; the browser then switches to local time.
  const [timeZone, setTimeZone] = useState<string | undefined>("UTC");
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    setTimeZone(undefined);
  }, []);
  // Keep the numbers fresh while the page is open and the order is running.
  // A finished order only changes when a listing goes live (checked every
  // 6 hours), so it isn't polled: that kept the database awake.
  useEffect(() => {
    if (!paid || finished) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 30_000);
    return () => clearInterval(timer);
  }, [paid, finished, router]);

  const now = Date.parse(order.now);
  const start = order.paidAt ? Date.parse(order.paidAt) : now;
  const total = tasks.length;
  const count = (group: TaskGroup) =>
    tasks.filter((task) => task.group === group).length;
  const live = count("live");
  const review = count("review");
  const submitted = live + review;
  const left = count("progress");
  const share = (value: number) => (total ? (value / total) * 100 : 0);
  const recent = tasks.filter(
    (task) => task.submittedAt && Date.parse(task.submittedAt) > now - 6 * HOUR,
  ).length;
  const pace = recent / Math.min(6, Math.max(1, (now - start) / HOUR));
  const lastSubmitted = Math.max(
    0,
    ...tasks.map((task) => Date.parse(task.submittedAt ?? "") || 0),
  );
  const checksEnd = lastSubmitted + 30 * DAY;
  const notFound = tasks.filter(
    (task) => task.group === "review" && task.checked,
  ).length;
  const replies = order.mail.filter((item) => item.kind === "reply").length;
  const dateTime = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });

  const activity = tasks
    .flatMap((task) => [
      ...(task.liveAt
        ? [{ task, kind: "live" as const, at: task.liveAt }]
        : []),
      ...(task.submittedAt && task.submittedAt !== task.liveAt
        ? [{ task, kind: "review" as const, at: task.submittedAt }]
        : []),
    ])
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 12);

  function open(next: Tab) {
    setTab(next);
    panel.current?.scrollIntoView({ behavior: "smooth" });
  }
  function downloadCsv() {
    const url = URL.createObjectURL(
      new Blob(
        [
          "﻿" +
            csv([
              [
                "Directory",
                "Website",
                "Kind",
                "Status",
                "Listing",
                "Submitted",
                "Live",
                "Note",
              ],
              ...tasks.map((task) => [
                task.site,
                task.domain,
                task.account ? "Account site" : "Open form",
                GROUPS.find((group) => group.key === task.group)!.label,
                task.listingUrl ?? "",
                task.submittedAt ?? "",
                task.liveAt ?? "",
                task.reason ?? "",
              ]),
            ]),
        ],
        { type: "text/csv" },
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${order.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "product"}-directories.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const steps = [
    unverified &&
      (!order.free || needEmail > 0) && {
        key: "email",
        Icon: RiAtLine,
        title: needEmail
          ? `${needEmail} ${needEmail === 1 ? "directory needs" : "directories need"} your email`
          : "Connect your email",
        text: needEmail
          ? "They send a sign-up link or code. Connect your email and forward its mail to us, and we’ll submit these too."
          : "We’re already submitting to directories that don’t need it. Connect it now in case one asks for a sign-up.",
        action: "Connect email",
        ActionIcon: RiAtLine,
        go: () => open("email"),
      },
    paid &&
      !finished &&
      !order.free &&
      inbox.status === "verified" &&
      inbox.listingEmail === inbox.address && {
        key: "own-email",
        Icon: RiAtLine,
        title: "Use an email on your own domain",
        text: "It looks more trustworthy, and some business sites require it.",
        action: "Add company email",
        ActionIcon: RiAtLine,
        go: () => open("email"),
      },
    paid &&
      !finished &&
      !order.details.phone && {
        key: "phone",
        Icon: RiPhoneLine,
        title: order.phoneWanted
          ? `${order.phoneWanted} ${order.phoneWanted === 1 ? "directory asks" : "directories ask"} for a phone number`
          : "Add a business phone and address",
        text: "Some directories won’t list a product without them.",
        action: "Add details",
        ActionIcon: RiPhoneLine,
        go: () => open("details"),
      },
    replies > 0 && {
      key: "reply",
      Icon: RiQuestionAnswerLine,
      title: `${replies} ${replies === 1 ? "email may need" : "emails may need"} your reply`,
      text: "A directory seems to have asked for something only you can answer.",
      action: "Open inbox",
      ActionIcon: RiInboxLine,
      go: () => {
        setMailFilter("reply");
        open("inbox");
      },
    },
  ].filter((step) => !!step);

  return (
    <main className="od">
      <header className="od-top">
        <Link href="/" className="od-brand">
          <Image src="/launches/mark.svg" alt="" width={36} height={36} />
          <span>
            GetLaunched<small>Directory dashboard</small>
          </span>
        </Link>
        <div>
          <Link className="od-link" href="/dashboard">
            <RiArrowLeftLine /> Dashboard
          </Link>
          <button
            type="button"
            className="od-link"
            onClick={() =>
              void authClient
                .signOut()
                .then(({ error }) =>
                  error ? setSignOutFailed(true) : window.location.assign("/"),
                )
                .catch(() => setSignOutFailed(true))
            }
          >
            <RiLogoutBoxRLine />{" "}
            {signOutFailed ? "Try signing out again" : "Sign out"}
          </button>
        </div>
        {siteConfig.email && (
          <p>
            Need help?{" "}
            <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>
          </p>
        )}
      </header>

      {order.issue === "duplicate_after_payment" ? (
        <p className="od-card od-notice">
          Someone else ordered submissions for this website just before your
          payment went through, so we won’t submit it twice. We’ll refund your
          payment. Contact us if the website is yours.
        </p>
      ) : order.status === "pending_payment" ? (
        <PaymentPending />
      ) : (
        <>
          {order.status === "refunded" && (
            <p className="od-card od-notice">
              This order was refunded, so no more directories will be submitted.
              Listings already made stay up.
            </p>
          )}
          <div className="od-row">
            <section className="od-card od-hero">
              <div className="od-product">
                <Image
                  src={order.logo}
                  alt=""
                  width={56}
                  height={56}
                  unoptimized
                />
                <div>
                  <h1>{order.name}</h1>
                  <a href={order.website} target="_blank" rel="noreferrer">
                    {new URL(order.website).hostname.replace(/^www\./, "")}
                  </a>
                </div>
                <span className="od-pill" data-tone="review">
                  {order.free ? "Free · " : ""}
                  {order.limit} directories
                </span>
              </div>
              <p className="od-muted">Submitted</p>
              <p className="od-big">
                {submitted} <span>of {total} submitted</span>
              </p>
              <p className="od-legend">
                <span data-series="live">
                  <b>{live}</b> live, verified
                </span>
                <span data-series="review">
                  <b>{review}</b> in review
                </span>
              </p>
              <div
                className="od-bar"
                role="progressbar"
                aria-label="Submitted"
                aria-valuenow={submitted}
                aria-valuemax={total}
              >
                <i data-series="live" style={{ width: `${share(live)}%` }} />
                <i
                  data-series="review"
                  style={{ width: `${share(review)}%` }}
                />
              </div>
              <p className="od-bar-ends">
                <span>{Math.round(share(submitted))}%</span>
                <span>{total} total</span>
              </p>
              <p>
                {finished
                  ? "We’ve tried every directory in your plan. Directories now publish on their own schedule."
                  : queued
                    ? order.queueAhead
                      ? `Your order is in the queue, with ${order.queueAhead} ${order.queueAhead === 1 ? "order" : "orders"} ahead of it. We check your details first, then start submitting. This page updates by itself.`
                      : "Your order is next in line. We check your details first, then start submitting, usually within a few minutes. This page updates by itself."
                    : waiting
                      ? `The last ${needEmail} need your email. Connect it below and we’ll finish them.`
                      : order.status === "refunded"
                        ? "Submissions have stopped."
                        : "We’re submitting your product. This page updates by itself."}
              </p>
            </section>
            <section className="od-card od-facts">
              <div>
                <p>
                  {finished ? "Time taken" : "Time running"}
                  <span
                    className="od-pill"
                    data-tone={
                      finished ? "live" : waiting || queued ? "wait" : "review"
                    }
                  >
                    {finished
                      ? "Done"
                      : waiting
                        ? "Waiting for you"
                        : queued
                          ? "Queued"
                          : paid
                            ? "Submitting"
                            : "Stopped"}
                  </span>
                </p>
                <strong>
                  {duration(
                    (order.completedAt ? Date.parse(order.completedAt) : now) -
                      start,
                  )}
                </strong>
                <small>
                  since {dateTime.format(start)} · {total - left} of {total}{" "}
                  finished
                </small>
              </div>
              <div>
                <p>Live checks</p>
                <strong>
                  {lastSubmitted ? duration(checksEnd - now) : "–"}
                </strong>
                <small>
                  {!lastSubmitted
                    ? "start after the first submission"
                    : checksEnd > now
                      ? `left, until ${dateTime.format(checksEnd)} · every 6 hours`
                      : "finished"}
                </small>
              </div>
              <div>
                <p>Pace, last 6 hours</p>
                <strong>
                  {pace.toFixed(1)} <span>submitted an hour</span>
                </strong>
                {paid && !finished && pace > 0 && (
                  <small>
                    about {duration((left / pace) * HOUR)} left at this pace
                  </small>
                )}
              </div>
            </section>
          </div>

          {order.free &&
            paid &&
            !order.issue &&
            (upgrading ? (
              <p className="od-card od-notice" role="status">
                <RiLoader4Line className="od-spin" aria-hidden="true" /> Payment
                received. We’re adding your new directories; this page updates
                by itself in a moment.
              </p>
            ) : (
              <UpgradeOffer orderId={order.id} />
            ))}

          {needEmail > 0 && <NextSteps steps={steps} />}

          <dl className="od-card od-counts">
            {GROUPS.map((group) => (
              <div key={group.key}>
                <dt data-series={group.key}>{group.label}</dt>
                <dd>{count(group.key)}</dd>
                <small>
                  {group.key === "live" && submitted
                    ? `${Math.round((live / submitted) * 100)}% of submitted`
                    : group.note}
                </small>
              </div>
            ))}
          </dl>

          <div className="od-row">
            <OrderChart
              tasks={tasks}
              start={start}
              now={now}
              timeZone={timeZone}
            />
            <section className="od-card od-stands">
              <h2>Where every directory stands</h2>
              <p className="od-muted">
                {total} directories. Pick a row to filter the listings.
              </p>
              <div className="od-stack" aria-hidden="true">
                {GROUPS.filter((group) => count(group.key)).map((group) => (
                  <i
                    key={group.key}
                    data-series={group.key}
                    style={{ flexGrow: count(group.key) }}
                  >
                    {share(count(group.key)) >= 12 &&
                      `${Math.round(share(count(group.key)))}%`}
                  </i>
                ))}
              </div>
              <ul>
                {GROUPS.map((group) => (
                  <li key={group.key}>
                    <button
                      type="button"
                      onClick={() => {
                        setStatus(group.key);
                        open("listings");
                      }}
                    >
                      <span data-series={group.key}>{group.label}</span>
                      <b>{count(group.key)}</b>
                      <small>{Math.round(share(count(group.key)))}%</small>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="od-muted">
                Live checks: {live} found on the directory, {notFound} not found
                yet. We can only check once a directory gives us a listing link.
              </p>
            </section>
          </div>

          {!needEmail && <NextSteps steps={steps} />}

          <div className="od-row od-bottom">
            <section className="od-card od-panel" ref={panel}>
              <div className="od-tabs" role="tablist" aria-label="Order">
                {TABS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    id={`od-tab-${key}`}
                    aria-selected={tab === key}
                    aria-controls="od-tabpanel"
                    onClick={() => setTab(key)}
                  >
                    {label}
                    {key === "listings" && <span>{total}</span>}
                    {key === "inbox" && <span>{order.mailCount}</span>}
                  </button>
                ))}
              </div>
              <div
                role="tabpanel"
                id="od-tabpanel"
                aria-labelledby={`od-tab-${tab}`}
              >
                {tab === "listings" && (
                  <OrderListings
                    orderId={order.id}
                    tasks={tasks}
                    status={status}
                    onStatus={setStatus}
                    onCsv={downloadCsv}
                    timeZone={timeZone}
                  />
                )}
                {tab === "inbox" && (
                  <OrderInbox
                    mail={order.mail}
                    total={order.mailCount}
                    filter={mailFilter}
                    onFilter={setMailFilter}
                    now={now}
                  />
                )}
                {tab === "email" && (
                  <CompanyEmail initial={inbox} finished={!paid || finished} />
                )}
                {tab === "details" && (
                  <BusinessDetails
                    orderId={order.id}
                    initial={order.details}
                    editable={paid && !finished}
                  />
                )}
                {tab === "report" && (
                  <OrderReport
                    name={order.name}
                    tasks={tasks}
                    finished={finished}
                    onCsv={downloadCsv}
                  />
                )}
              </div>
            </section>
            <section
              className="od-card od-activity"
              aria-labelledby="od-activity-title"
            >
              <div className="od-activity-head">
                <h2 id="od-activity-title">Latest activity</h2>
                {paid && !finished && (
                  <span className="od-live" data-queued={queued || undefined}>
                    <i aria-hidden="true" />
                    {queued ? "Queued" : "Live"}
                  </span>
                )}
              </div>
              {current ? (
                <p className="od-now" role="status">
                  <RiLoader4Line aria-hidden="true" />
                  <span>
                    Working on <b>{current.site}</b> now
                  </span>
                </p>
              ) : queued ? (
                <p className="od-now" role="status">
                  <RiTimeLine aria-hidden="true" />
                  <span>
                    {order.queueAhead
                      ? `In the queue, ${order.queueAhead} ${order.queueAhead === 1 ? "order" : "orders"} ahead`
                      : "Next in line, starting soon"}
                  </span>
                </p>
              ) : null}
              {!activity.length && !queued && (
                <p className="od-muted">
                  Submissions show up here as they happen.
                </p>
              )}
              <ul>
                {activity.map(({ task, kind, at }) => (
                  <li key={task.id + kind}>
                    <i data-tone={kind}>
                      {kind === "live" ? <RiCheckLine /> : <RiSendPlaneLine />}
                    </i>
                    <div>
                      <span>
                        {kind === "live" ? "Live on " : "Submitted to "}
                        <b>{task.site}</b>
                      </span>
                      <time dateTime={at}>{ago(at, now)}</time>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </main>
  );
}

type Step = {
  key: string;
  Icon: typeof RiAtLine;
  title: string;
  text: string;
  action: string;
  ActionIcon: typeof RiAtLine;
  go: () => void;
};
function NextSteps({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return (
    <section className="od-card od-steps" aria-labelledby="od-steps-title">
      <h2 id="od-steps-title">Next steps for you</h2>
      <p className="od-muted">Everything else runs on its own.</p>
      <ul>
        {steps.map(({ key, Icon, ActionIcon, ...step }) => (
          <li key={key}>
            <i data-tone="review">
              <Icon />
            </i>
            <div>
              <strong>{step.title}</strong>
              <p>{step.text}</p>
            </div>
            <button type="button" className="od-button" onClick={step.go}>
              <ActionIcon /> {step.action}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
