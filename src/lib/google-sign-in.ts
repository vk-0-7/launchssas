import { authClient } from "~/lib/auth-client";
import { safeAuthReturnTo, signInFallbackURL } from "./auth-return";
export * from "./auth-return";

export async function startGoogleSignIn(callbackURL: string) {
  const safeCallbackURL = safeAuthReturnTo(callbackURL);
  const result = await authClient.signIn.social({
    provider: "google",
    callbackURL: safeCallbackURL,
    newUserCallbackURL: safeCallbackURL,
    errorCallbackURL: signInFallbackURL(safeCallbackURL, true),
  });

  if (result.error) {
    throw new Error(result.error.message ?? "Google sign-in could not start.");
  }
}
