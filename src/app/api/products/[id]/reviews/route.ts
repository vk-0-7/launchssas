import { auth } from "~/lib/auth";
import { reviewInput, saveReview } from "~/server/reviews";

const ERRORS = {
  not_found: ["Product not found.", 404],
  not_open: ["Reviews open when this launch goes live.", 409],
  own_launch: ["You can’t review your own launch.", 403],
  rate_limited: [
    "You’ve posted a lot of reviews today. Try again tomorrow.",
    429,
  ],
} as const;

/** Adds or updates the signed-in person's review. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user)
    return Response.json(
      { error: "Sign in to write a review." },
      { status: 401 },
    );
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const input = reviewInput.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json(
      { error: "Pick a rating and write 20 to 1,000 characters." },
      { status: 400 },
    );
  const result = await saveReview((await params).id, user.id, input.data);
  if (result.ok) return Response.json({ ok: true });
  const [error, status] = ERRORS[result.reason];
  return Response.json({ error }, { status });
}
