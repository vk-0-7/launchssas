import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { previewOffer } from "~/server/directory-offers";

export const dynamic = "force-dynamic";

const TRIGGERS = ["launch", "free_done", "existing"] as const;

/**
 * The directory offer email as it would be sent now, for checking before
 * sending. ?trigger=launch|free_done|existing, &format=text for the plain
 * version. Admins only.
 */
export async function GET(request: Request) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!isAdmin(user)) return new Response(null, { status: 404 });
  const params = new URL(request.url).searchParams;
  const trigger =
    TRIGGERS.find((value) => value === params.get("trigger")) ?? "launch";
  const email = await previewOffer(trigger);
  const text = params.get("format") === "text";
  return new Response(
    text ? `Subject: ${email.subject}\n\n${email.text}` : email.html,
    {
      headers: {
        "Content-Type": text
          ? "text/plain; charset=utf-8"
          : "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "Content-Security-Policy":
          "default-src 'none'; img-src * data:; style-src 'unsafe-inline'",
      },
    },
  );
}
