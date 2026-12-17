"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { LaunchShell } from "./LaunchShell";
import "~/styles/product-page.css";
import "~/styles/account.css";

const TABS = [
  ["Dashboard", "/dashboard"],
  ["Analytics", "/dashboard/analytics"],
  ["Saved & lists", "/dashboard/collections"],
  ["Ads", "/dashboard/ads"],
  ["Profile", "/dashboard/profile"],
  ["Settings", "/dashboard/settings"],
] as const;

/** The frame around every account page: tabs, a title and its actions. */
export function AccountShell({
  title,
  intro,
  actions,
  children,
}: {
  title: string;
  intro?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const path = usePathname();
  const tabs = useRef<HTMLElement>(null);
  // On phones the tabs scroll sideways; start with the current one in view.
  useEffect(() => {
    const bar = tabs.current;
    const current = bar?.querySelector<HTMLElement>("[aria-current]");
    if (bar && current)
      bar.scrollLeft =
        current.offsetLeft - (bar.clientWidth - current.offsetWidth) / 2;
  }, [path]);
  return (
    <LaunchShell>
      <div className="acct">
        <nav ref={tabs} className="acct-tabs" aria-label="Your account">
          {TABS.map(([label, href]) => (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="acct-title">
          <div>
            <h1>{title}</h1>
            {intro && <p>{intro}</p>}
          </div>
          {actions && <div className="acct-actions">{actions}</div>}
        </div>
        {children}
      </div>
    </LaunchShell>
  );
}
