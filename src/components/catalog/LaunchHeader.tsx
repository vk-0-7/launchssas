"use client";
import Image from "next/image";
import Link from "next/link";
import {
  RiAddLine,
  RiUser3Line,
  RiDashboardLine,
  RiBarChartBoxLine,
  RiSettings3Line,
  RiLogoutBoxRLine,
  RiMegaphoneLine,
  RiBookmarkLine,
} from "react-icons/ri";
import { useEffect, useId, useRef, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { NotificationBell } from "./NotificationBell";

export function LaunchHeader() {
  const { data: session, isPending } = authClient.useSession();
  const [notifications, setNotifications] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [accountError, setAccountError] = useState("");
  const accountPanel = useRef<HTMLDivElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const accountId = useId();
  useEffect(() => {
    if (!accountOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!accountPanel.current?.contains(event.target as Node))
        setAccountOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountButton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [accountOpen]);

  async function signOut() {
    setSigningOut(true);
    setAccountError("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error();
      window.location.assign("/");
    } catch {
      setAccountError("Couldn’t sign out. Please try again.");
      setSigningOut(false);
    }
  }
  const notificationPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!notifications) return;
    const dismiss = (event: PointerEvent) => {
      if (!notificationPanel.current?.contains(event.target as Node))
        setNotifications(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNotifications(false);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [notifications]);
  const accountName = session?.user?.name?.trim();
  const action = (
    <>
      <RiAddLine /> New Launch
    </>
  );
  return (
    <header className="launch-header">
      <div className="launch-brand">
        <Link href="/">
          <Image src="/launches/mark.svg" alt="" width={34} height={34} />
          GetLaunched
        </Link>
      </div>
      <Link
        className="new-launch"
        href={
          session?.user
            ? "/dashboard/product/new"
            : "/sign-in?returnTo=%2Fdashboard%2Fproduct%2Fnew"
        }
        prefetch={false}
      >
        {action}
      </Link>
      <div className="header-notifications" ref={notificationPanel}>
        <NotificationBell
          open={notifications}
          onToggle={() => {
            setAccountOpen(false);
            setNotifications(!notifications);
          }}
          onNavigate={() => setNotifications(false)}
        />
      </div>
      {!isPending && !session?.user ? (
        <Link className="header-login" href="/sign-in?returnTo=%2Fdashboard">
          Log in
        </Link>
      ) : (
        <div className="header-account" ref={accountPanel}>
          <button
            type="button"
            className="account"
            ref={accountButton}
            aria-label="Account menu"
            disabled={isPending}
            aria-expanded={accountOpen}
            aria-controls={accountId}
            onClick={() => {
              setNotifications(false);
              setAccountOpen(!accountOpen);
            }}
          >
            <RiUser3Line />
          </button>
          {accountOpen && (
            <div className="account-dropdown" id={accountId}>
              <div className="account-summary">
                <strong>
                  {accountName?.length ? accountName : "Your workspace"}
                </strong>
                <span>
                  {session?.user?.email ?? "Manage your products and account"}
                </span>
              </div>
              <nav aria-label="Your workspace">
                <Link href="/dashboard" onClick={() => setAccountOpen(false)}>
                  <RiDashboardLine />
                  Dashboard
                </Link>
                <Link
                  href="/dashboard/analytics"
                  onClick={() => setAccountOpen(false)}
                >
                  <RiBarChartBoxLine />
                  Analytics
                </Link>
                <Link
                  href="/dashboard/collections"
                  onClick={() => setAccountOpen(false)}
                >
                  <RiBookmarkLine />
                  Saved & lists
                </Link>
                <Link
                  href="/dashboard/ads"
                  onClick={() => setAccountOpen(false)}
                >
                  <RiMegaphoneLine />
                  Your ads
                </Link>
                <Link
                  href="/dashboard/profile"
                  onClick={() => setAccountOpen(false)}
                >
                  <RiUser3Line />
                  Profile
                </Link>
                <Link
                  href="/dashboard/settings"
                  onClick={() => setAccountOpen(false)}
                >
                  <RiSettings3Line />
                  Settings
                </Link>
              </nav>
              <div className="account-menu-footer">
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void signOut()}
                >
                  <RiLogoutBoxRLine />
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
                {accountError && <p role="alert">{accountError}</p>}
              </div>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
