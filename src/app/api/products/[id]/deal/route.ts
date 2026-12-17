import { revalidatePath } from "next/cache";
import { auth } from "~/lib/auth";
import { dealInputSchema, removeDeal, saveDeal } from "~/server/deals";

type Params = { params: Promise<{ id: string }> };

const ERRORS = {
  not_found: ["Launch not found.", 404],
  locked: ["This launch can’t have a deal.", 409],
  bad_url: ["The deal link must be on your product’s website.", 400],
  bad_date: ["Pick an end date within the next year.", 400],
} as const;

async function signedIn(request: Request) {
  return (await auth.api.getSession({ headers: request.headers }))?.user;
}

/** The maker sets or replaces the launch deal. */
export async function PUT(request: Request, { params }: Params) {
  const user = await signedIn(request);
  if (!user)
    return Response.json({ error: "Sign in to add a deal." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const input = dealInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success)
    return Response.json(
      {
        error:
          input.error.issues[0]?.path[0] === "code"
            ? "Use letters, numbers, - and _ in the code (up to 40)."
            : "Add a short offer (3–80 characters) and a valid link.",
      },
      { status: 400 },
    );
  const result = await saveDeal((await params).id, user.id, input.data);
  if (result.ok) {
    revalidatePath("/deals");
    return Response.json({ ok: true });
  }
  const [error, status] = ERRORS[result.reason];
  return Response.json({ error }, { status });
}

/** The maker ends the deal early. */
export async function DELETE(request: Request, { params }: Params) {
  const user = await signedIn(request);
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const removed = await removeDeal((await params).id, user.id);
  if (removed) revalidatePath("/deals");
  return removed
    ? Response.json({ ok: true })
    : Response.json({ error: "No deal to remove." }, { status: 404 });
}
