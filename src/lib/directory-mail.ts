export type MailKind = "reply" | "decision" | "verification" | "other";

const DECISION =
  /\b(approved|accepted|published|rejected|declined|not accepted|now live|is live|went live|has been (listed|added))\b/i;
const REJECTED = /\b(rejected|declined|not accepted|not approved)\b/i;
const VERIFICATION =
  /\b(verif\w*|confirm\w*|activat\w*|magic link|sign[- ]?in|log[- ]?in|one[- ]time|otp|code)\b/i;
const REPLY =
  /\b(please (reply|respond|provide|send us)|get back to us|could you (please )?(send|provide|share|tell)|can you (please )?(send|provide|share|tell)|need (more|additional) (info\w*|details)|action required|missing (info\w*|details))\b/i;
const NO_REPLY = /^(no-?reply|do-?not-?reply|notifications?)\b/i;

/**
 * Sorts a directory's email by its wording. Only a guide for the customer:
 * the agent doesn't use it.
 */
export function classifyMail(mail: {
  from: string;
  subject: string;
  text: string;
  codes: string[];
}): { kind: MailKind; approved: boolean } {
  const approved = DECISION.test(mail.subject) && !REJECTED.test(mail.subject);
  if (DECISION.test(mail.subject)) return { kind: "decision", approved };
  if (mail.codes.length || VERIFICATION.test(mail.subject))
    return { kind: "verification", approved: false };
  if (!NO_REPLY.test(mail.from) && REPLY.test(mail.subject + "\n" + mail.text))
    return { kind: "reply", approved: false };
  return { kind: "other", approved: false };
}
