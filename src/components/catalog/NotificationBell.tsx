"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RiNotification3Line } from "react-icons/ri";
import { authClient } from "~/lib/auth-client";
import { displayName } from "~/lib/display-name";
import type { PublicNotification } from "~/server/engagement";

type Feed = { unread: number; items: PublicNotification[] };

/**
 * How often an open, visible tab checks for new notifications. Each check
 * wakes the database, so it stays well above Neon's 5-minute sleep timer;
 * coming back to the tab checks at once.
 */
const POLL_MS = 15 * 60_000;
const RECHECK_AFTER_MS = 60_000;

function ago(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

function describe(item: PublicNotification) {
  const who = displayName(item.actor, "Someone");
  if (item.type === "upvote") return [who, "upvoted", item.product.name];
  if (item.type === "reply")
    return [who, "replied to you on", item.product.name];
  if (item.type === "review") return [who, "reviewed", item.product.name];
  if (item.type === "launch") return [who, "launched", item.product.name];
  if (item.type === "invite")
    return [who, "invited you as a co-maker of", item.product.name];
  return [who, "commented on", item.product.name];
}

function href(item: PublicNotification) {
  if (item.type === "invite") return "/dashboard#invites";
  return (
    "/products/" +
    item.product.id +
    (item.type === "review"
      ? "#reviews"
      : item.commentId
        ? "#comment-" + item.commentId
        : "")
  );
}

export function NotificationBell({
  open,
  onToggle,
  onNavigate,
}: {
  open: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id;
  const [feed, setFeed] = useState<Feed | null>(null);
  // Items that were unread when the panel opened stay highlighted until it closes.
  const [fresh, setFresh] = useState<string[]>([]);

  const load = useCallback(async () => {
    const response = await fetch("/api/notifications").catch(() => null);
    if (!response?.ok) return null;
    const data = (await response.json()) as Feed;
    setFeed(data);
    return data;
  }, []);

  useEffect(() => {
    setFeed(null);
    if (!userId) return;
    let last = Date.now();
    const check = () => {
      last = Date.now();
      void load();
    };
    check();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") check();
    }, POLL_MS);
    const back = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - last > RECHECK_AFTER_MS
      )
        check();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [userId, load]);

  useEffect(() => {
    if (!open || !userId) return;
    let cancelled = false;
    void (async () => {
      const data = await load();
      if (cancelled || !data?.unread) return;
      setFresh(data.items.filter((item) => !item.read).map((i) => i.id));
      setFeed({ ...data, unread: 0 });
      await fetch("/api/notifications/read", { method: "POST" }).catch(
        () => undefined,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [open, userId, load]);

  useEffect(() => {
    if (!open) setFresh([]);
  }, [open]);

  const unread = feed?.unread ?? 0;
  return (
    <>
      <button
        type="button"
        className="notification-button"
        aria-label={
          unread ? `Notifications, ${unread} unread` : "Notifications"
        }
        aria-expanded={open}
        onClick={onToggle}
      >
        <RiNotification3Line />
        {unread > 0 && (
          <span className="notification-count" aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          className="alerts notification-panel"
          role="region"
          aria-label="Notifications"
        >
          {!userId ? (
            <p>
              <Link href="/sign-in?returnTo=%2Fdashboard" onClick={onNavigate}>
                Sign in
              </Link>{" "}
              to see upvotes and comments on your launches.
            </p>
          ) : !feed ? (
            <p>Loading…</p>
          ) : feed.items.length === 0 ? (
            <p>
              No notifications yet. You’ll hear here when people upvote or
              comment on your launches.
            </p>
          ) : (
            <ol>
              {feed.items.map((item) => {
                const [who, action, product] = describe(item);
                return (
                  <li key={item.id} data-unread={fresh.includes(item.id)}>
                    <Link href={href(item)} onClick={onNavigate}>
                      <span className="notification-avatar" aria-hidden="true">
                        {(who?.[0] ?? "?").toUpperCase()}
                      </span>
                      <span className="notification-text">
                        <span>
                          <strong>{who}</strong> {action}{" "}
                          <strong>{product}</strong>
                        </span>
                        {item.excerpt && (
                          <span className="notification-excerpt">
                            “{item.excerpt}”
                          </span>
                        )}
                      </span>
                      <time dateTime={item.createdAt}>
                        {ago(item.createdAt)}
                      </time>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </>
  );
}
