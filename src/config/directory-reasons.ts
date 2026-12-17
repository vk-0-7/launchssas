/** Customer-facing text for why a directory needed a person or was skipped. */
export const DIRECTORY_REASONS: Record<string, string> = {
  email_needed:
    "Needs your email: connect it and forward its mail, then we submit this one",
  human_check:
    "The directory uses a human check, so our team finishes this one by hand",
  human_review: "Our team submits this directory by hand",
  oauth_only:
    "The directory only allows Google or GitHub sign-in, so our team finishes this one by hand",
  phone_required:
    "The directory asks for a phone number, so our team finishes this one by hand",
  agent_failed: "Our team is finishing this one by hand",
  manual: "Our team submits this directory by hand",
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
