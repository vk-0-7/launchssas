import { auth } from "~/lib/auth";
import { verifyBadge } from "~/server/badge-check";
import { allow } from "~/server/rate-limit";

/** The maker asks us to look for the badge on their website. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  // Each check fetches the maker's site: keep it to a few an hour.
  if (!(await allow(`badge-verify:${id}`, 6, 60 * 60 * 1000)))
    return Response.json(
      { error: "Too many checks. Try again in an hour." },
      { status: 429 },
    );
  const result = await verifyBadge(id, user.id);
  if (result.ok) return Response.json({ found: result.found });
  return result.reason === "not_found"
    ? Response.json({ error: "Launch not found." }, { status: 404 })
    : Response.json(
        {
          error:
            "We couldn’t open your website. Check it’s online and try again.",
        },
        { status: 502 },
      );
}
