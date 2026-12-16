"use client";

import { useRef, type ComponentProps, type MouseEvent } from "react";
import {
  safeAuthReturnTo,
  signInFallbackURL,
  startGoogleSignIn,
} from "~/lib/google-sign-in";

type Props = Omit<ComponentProps<"a">, "href"> & {
  callbackURL?: string;
};

function shouldUseNormalLink(event: MouseEvent<HTMLAnchorElement>) {
  return (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  );
}

export function GoogleSignInLink({
  callbackURL = "/dashboard",
  onClick,
  children,
  ...props
}: Props) {
  const signInStarted = useRef(false);
  const safeCallbackURL = safeAuthReturnTo(callbackURL);
  const fallbackURL = signInFallbackURL(safeCallbackURL);

  async function startSignIn(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || shouldUseNormalLink(event)) return;

    event.preventDefault();
    if (signInStarted.current) return;
    signInStarted.current = true;

    try {
      await startGoogleSignIn(safeCallbackURL);
    } catch {
      window.location.assign(signInFallbackURL(safeCallbackURL, true));
    }
  }

  return (
    <a {...props} href={fallbackURL} onClick={(event) => void startSignIn(event)}>
      {children}
    </a>
  );
}
