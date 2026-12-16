const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

export function getPostHogHost() {
  return process.env.NEXT_PUBLIC_POSTHOG_HOST ?? DEFAULT_POSTHOG_HOST;
}

export function getPostHogAssetsHost(host = getPostHogHost()) {
  return host.replace(
    /^(https?:\/\/)([^.]+)\.i\.posthog\.com$/,
    "$1$2-assets.i.posthog.com",
  );
}

export function getPostHogUiHost(host = getPostHogHost()) {
  return host.replace(".i.posthog.com", ".posthog.com");
}

export function isPostHogEnabled() {
  return Boolean(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN);
}
