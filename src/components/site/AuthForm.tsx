"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { FcGoogle } from "react-icons/fc";
import { RiArrowRightLine, RiMailLine } from "react-icons/ri";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { authClient } from "~/lib/auth-client";
import {
  signInReturnTo,
  signInFallbackURL,
  startGoogleSignIn,
} from "~/lib/google-sign-in";

import "~/styles/sign-in.css";

export function AuthForm({
  googleEnabled,
  emailEnabled,
}: {
  googleEnabled: boolean;
  emailEnabled: boolean;
}) {
  const params = useSearchParams();
  const callbackURL = signInReturnTo(params.toString());
  const { data: session } = authClient.useSession();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"google" | "email" | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(
    params.has("authError") || params.has("error")
      ? "Sign-in couldn’t be completed. Please try again."
      : "",
  );

  useEffect(() => {
    if (session?.user) window.location.replace(callbackURL);
  }, [session?.user, callbackURL]);

  async function google() {
    if (!googleEnabled) return setError("Google sign-in isn’t configured yet.");
    setBusy("google");
    setError("");
    try {
      await startGoogleSignIn(callbackURL);
    } catch {
      setError("Google sign-in couldn’t start. Please try again.");
      setBusy(null);
    }
  }

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!emailEnabled)
      return setError("Email sign-in is temporarily unavailable.");
    setBusy("email");
    setError("");
    try {
      const result = await authClient.signIn.magicLink({
        email: email.trim(),
        callbackURL,
        newUserCallbackURL: callbackURL,
        errorCallbackURL: signInFallbackURL(callbackURL),
      });
      if (result.error) {
        setError(
          result.error.status === 503
            ? "Email sign-in is temporarily unavailable."
            : result.error.status === 429
              ? "We’ve sent several links to this address. Check your inbox, or try again in an hour."
              : "We couldn’t send the link. Please try again in a minute.",
        );
        return;
      }
      setSent(true);
    } catch {
      setError("We couldn’t send the link. Please try again in a minute.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <LaunchShell className="sign-in-page" bare>
      <section className="sign-in-panel" aria-labelledby="sign-in-title">
        <Image src="/launches/mark.svg" width={34} height={34} alt="" />
        <h1 id="sign-in-title">
          {sent ? "Check your inbox" : "Welcome to GetLaunched"}
        </h1>
        {sent ? (
          <>
            <p role="status">
              We sent a sign-in link to {email}. It expires in 10 minutes.
            </p>
            <button className="sign-in-google" onClick={() => setSent(false)}>
              Use another email
            </button>
          </>
        ) : (
          <>
            <p>Sign in or create your account to get started</p>
            <button
              className="sign-in-google"
              onClick={google}
              disabled={!!busy}
            >
              <FcGoogle />{" "}
              {busy === "google" ? "Opening Google…" : "Continue with Google"}
            </button>
            <div className="sign-in-divider">
              <span>Or continue with email</span>
            </div>
            <form onSubmit={sendLink}>
              <label>
                <RiMailLine />
                <input
                  type="email"
                  aria-label="Email address"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={!!busy}
                />
              </label>
              <button disabled={!email.trim() || !!busy}>
                {busy === "email" ? "Sending…" : "Send magic link"}{" "}
                <RiArrowRightLine />
              </button>
            </form>
            {error && <p role="alert">{error}</p>}
            <small>
              By continuing, you agree to our{" "}
              <Link href="/terms-and-conditions">Terms of Service</Link> and{" "}
              <Link href="/privacy-policy">Privacy Policy</Link>.
            </small>
          </>
        )}
      </section>
    </LaunchShell>
  );
}
