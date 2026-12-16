"use client";

import { useEffect } from "react";
import posthog from "posthog-js";
import { authClient } from "~/lib/auth-client";
import { isPostHogEnabled } from "~/config/posthog";
import { initPostHogClient } from "~/lib/posthog-client";

export function PostHogIdentify() {
  const { data: session } = authClient.useSession();
  const user = session?.user;

  useEffect(() => {
    if (!isPostHogEnabled()) return;

    initPostHogClient();

    if (user) {
      posthog.identify(user.id, {
        email: user.email,
        name: user.name,
      });
      return;
    }

    posthog.reset();
  }, [user]);

  return null;
}
