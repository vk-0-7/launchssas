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
  const { data: session } = authClient.useSession();
  return (
    <nav className="lms-nav mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
      <Link href="/" className="flex items-center gap-2 font-bold tracking-[-.04em] text-[#25251f]">
        <Image src={logo} alt="" className="lms-logo-image lms-nav-logo rounded-[9px]" priority />
        <span className="text-lg">ListMySaaS</span>
      </Link>
      {!hideActions && <div className="flex items-center gap-4 text-sm font-medium">
        {!compact && <Link href="/directories" className="text-black/55 hover:text-black">Directories</Link>}
        {!compact && <Link href="/pricing" className="text-black/55 hover:text-black">Pricing</Link>}
        {session?.user ? (
          <>
            <Link href="/dashboard" className="lms-nav-button">Dashboard</Link>
            <button type="button" aria-label="Sign out" className="text-black/45 hover:text-black" onClick={() => void authClient.signOut({ fetchOptions: { onSuccess: () => { router.push("/"); router.refresh(); } } })}><LogOut className="h-4 w-4" /></button>
          </>
        ) : <GoogleSignInLink className="lms-nav-button">Sign in</GoogleSignInLink>}
      </div>}
    </nav>
  );
}
