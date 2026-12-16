import { auth } from "~/lib/auth";
import { reportContent, reportInput } from "~/server/reports";

export async function POST(request: Request) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user)
    return Response.json({ error: "Sign in to report." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON." }, { status: 415 });
  const input = reportInput.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Choose a reason." }, { status: 400 });
  const result = await reportContent(user.id, input.data);
  if (result.ok) return Response.json({ reported: true }, { status: 201 });
  if (result.reason === "not_found")
    return Response.json(
      { error: "That was already removed." },
      { status: 404 },
    );
  if (result.reason === "own_content")
    return Response.json(
      { error: "You can’t report your own launch or comment." },
      { status: 400 },
    );
  return Response.json(
    { error: "You’ve sent a lot of reports today. Try again tomorrow." },
    { status: 429 },
  );
}
