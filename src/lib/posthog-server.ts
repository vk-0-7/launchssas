import { PostHog } from "posthog-node";
import { getPostHogHost, isPostHogEnabled } from "~/config/posthog";

let posthogClient: PostHog | null = null;

export function getPostHogServer() {
  if (!isPostHogEnabled()) return null;

  posthogClient ??= new PostHog(
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN!,
    {
      host: getPostHogHost(),
      flushAt: 1,
      flushInterval: 0,
    },
  );

  return posthogClient;
}
