"use client";

import Link from "next/link";
import { FcGoogle } from "react-icons/fc";
import { authClient } from "~/lib/auth-client";
import { GoogleSignInLink } from "./GoogleSignInLink";

export function LandingAccountActions({
  variant,
  initialSignedIn,
}: {
  variant: "hero" | "nav" | "mobile-nav";
  initialSignedIn: boolean;
}) {
  const { data: session, isPending } = authClient.useSession();
  const signedIn = isPending ? initialSignedIn : Boolean(session?.user);

  if (variant === "hero") {
    return <div className="mt-4 flex w-full flex-col gap-2 md:w-fit md:flex-row">
      {signedIn ? (
        <Link href="/dashboard" className="lms-reference-primary">Open app</Link>
      ) : (
        <>
          <Link href="/dashboard" className="lms-reference-primary">Get listed</Link>
          <GoogleSignInLink className="lms-reference-secondary"><FcGoogle className="h-4 w-4" aria-hidden="true" />Sign in with Google</GoogleSignInLink>
        </>
      )}
    </div>;
  }

  if (variant === "mobile-nav") {
    return signedIn ? (
      <Link href="/dashboard" className="lms-mobile-nav-cta">Open app</Link>
    ) : (
      <>
        <GoogleSignInLink>Sign in</GoogleSignInLink>
        <Link href="/dashboard" className="lms-mobile-nav-cta">Open app</Link>
      </>
    );
  }

  return signedIn ? (
    <Link href="/dashboard" className="lms-nav-button">Open app</Link>
  ) : (
    <>
      <GoogleSignInLink className="lms-nav-copy font-medium text-[#666] transition-opacity hover:opacity-50">Sign in</GoogleSignInLink>
      <Link href="/dashboard" className="lms-nav-button">Open app</Link>
    </>
  );
}
