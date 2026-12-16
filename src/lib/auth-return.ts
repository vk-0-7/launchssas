export const DEFAULT_AUTH_RETURN_TO = "/dashboard";

export function safeAuthReturnTo(value: string | null | undefined) {
  return value?.startsWith("/") &&
    !value.startsWith("//") &&
    !/[\\\t\r\n]/.test(value)
    ? value
    : DEFAULT_AUTH_RETURN_TO;
}

export function signInReturnTo(search: string) {
  return safeAuthReturnTo(new URLSearchParams(search).get("returnTo"));
}

export function signInFallbackURL(callbackURL: string, authError = false) {
  const params = new URLSearchParams({
    returnTo: safeAuthReturnTo(callbackURL),
  });
  if (authError) params.set("authError", "google");
  return `/sign-in?${params.toString()}`;
}
