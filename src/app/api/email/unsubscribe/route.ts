import {
  setEmailPreferences,
  verifyUnsubscribeToken,
} from "~/server/email-notifications";

/**
 * One-click unsubscribe (RFC 8058). Mail clients POST here from the
 * List-Unsubscribe header; the /unsubscribe page posts here too. The signed
 * token in the query proves the link came from one of our emails.
 */
export async function POST(request: Request) {
  const query = new URL(request.url).searchParams;
  const userId = query.get("u") ?? "";
  const scope = query.get("s") ?? "";
  const token = query.get("t") ?? "";
  if (!userId || !verifyUnsubscribeToken(userId, scope, token))
    return Response.json(
      { error: "This unsubscribe link is invalid." },
      { status: 400 },
    );
  try {
    await setEmailPreferences(userId, { [scope]: false });
  } catch {
    // The account was deleted: nothing will be sent to it anyway.
  }
  return Response.json({ unsubscribed: scope });
}
