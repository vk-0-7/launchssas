"use client";

import Link from "next/link";
import Image from "next/image";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import logo from "~/app/logo.png";
import { authClient } from "~/lib/auth-client";
import { GoogleSignInLink } from "./GoogleSignInLink";

export function Nav({ compact = false, hideActions = false }: { compact?: boolean; hideActions?: boolean }) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  return (
    <nav className="lms-nav mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
      <Link href="/" className="flex items-center gap-2 font-bold tracking-[-.04em] text-[#25251f]">
        <Image src={logo} alt="" className="lms-logo-image lms-nav-logo rounded-[9px]" priority />
        <span className="text-lg">GetLaunched</span>
      </Link>
      {!hideActions && <div className="flex shrink-0 items-center gap-3 whitespace-nowrap text-sm font-medium sm:gap-4">
        {!compact && <Link href="/directories" className="text-black/55 hover:text-black">Directories</Link>}
        {/* Signed-in phones need the room for Dashboard and sign out. */}
        {!compact && <Link href="/pricing" className={"text-black/55 hover:text-black" + (session?.user ? " max-sm:hidden" : "")}>Pricing</Link>}
        {session?.user ? (
          <>
            <Link href="/dashboard" className="lms-nav-button">Dashboard</Link>
            <button type="button" aria-label="Sign out" className="text-black/45 hover:text-black" onClick={() => void authClient.signOut({ fetchOptions: { onSuccess: () => { router.push("/"); router.refresh(); } } })}><LogOut className="h-4 w-4" /></button>
          </>
        ) : isPending ? (
          // Hold the space so signed-in visitors don't see "Sign in" flash.
          <span aria-hidden="true" className="lms-nav-button invisible">Dashboard</span>
        ) : <GoogleSignInLink className="lms-nav-button">Sign in</GoogleSignInLink>}
      </div>}
    </nav>
  );
}
