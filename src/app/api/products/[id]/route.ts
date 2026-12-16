import { auth } from "~/lib/auth";
import { editLaunch, launchEditSchema } from "~/server/launch-edit";

/** The maker edits their launch. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user)
    return Response.json({ error: "Sign in to edit." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  if (Number(request.headers.get("content-length")) > 4200000)
    return Response.json({ error: "Use smaller images." }, { status: 413 });
  const input = launchEditSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success)
    return Response.json(
      { error: "Check your product details, video link and images." },
      { status: 400 },
    );
  const { id } = await params;
  const result = await editLaunch(id, user.id, input.data);
  if (result.ok) return Response.json({ url: "/products/" + id });
  return result.reason === "not_found"
    ? Response.json({ error: "Launch not found." }, { status: 404 })
    : result.reason === "locked"
      ? Response.json(
          { error: "This launch was refunded and can’t be edited." },
          { status: 409 },
        )
      : Response.json(
          { error: "Upload a square logo and valid images." },
          { status: 400 },
        );
}
