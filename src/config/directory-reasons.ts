/** Customer-facing text for why a directory needed a person or was skipped. */
export const DIRECTORY_REASONS: Record<string, string> = {
  email_needed:
    "Needs your email: connect it and forward its mail, then we submit this one",
  human_check: "The directory uses a human check our browser cannot pass",
  human_review: "The directory needs a person to submit",
  oauth_only: "The directory only allows Google or GitHub sign-in",
  phone_required: "The directory asks for a phone number",
  agent_failed: "We couldn’t get through the directory’s form",
  manual: "The directory needs a person to submit",
  paid_only: "Only paid listings are offered",
  badge_required: "The directory lists you only with its badge on your site",
  no_form: "No public way to submit a product",
  offline: "The directory is offline or has moved",
  declined: "The directory declined the submission",
  refunded: "Stopped because the order was refunded",
  unproven: "Not in our current directory list",
  skipped: "Skipped",
};

export function reasonText(reason: string | null | undefined) {
  return reason ? (DIRECTORY_REASONS[reason] ?? null) : null;
}
