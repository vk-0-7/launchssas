import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import {
  assistInput,
  assistView,
  sendAssistInput,
  startAssist,
} from "~/server/directory/assist";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };
const ID = /^[a-z0-9]{1,40}$/i;

async function admin(request: Request) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  return isAdmin(user) ? user! : null;
}

/** The live view of the worker's browser. Admins only. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> },
) {
  if (!(await admin(request))) return new Response(null, { status: 404 });
  const { taskId } = await params;
  if (!ID.test(taskId)) return new Response(null, { status: 404 });
  const since = new URL(request.url).searchParams.get("since");
  const view = await assistView(
    taskId,
    since && !Number.isNaN(Date.parse(since)) ? new Date(since) : null,
  );
  if (!view)
    return Response.json(
      { error: "No session for this directory." },
      { status: 404, headers: noStore },
    );
  return Response.json(view, { headers: noStore });
}

/** Starts a session ({ kind: "start" }) or sends the admin's input. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> },
) {
  const user = await admin(request);
  if (!user) return new Response(null, { status: 404 });
  const { taskId } = await params;
  if (!ID.test(taskId)) return new Response(null, { status: 404 });
  const body: unknown = await request.json().catch(() => null);
  if (
    body &&
    typeof body === "object" &&
    (body as { kind?: unknown }).kind === "start"
  ) {
    const started = await startAssist(user.id, taskId);
    return started.ok
      ? Response.json({ ok: true }, { headers: noStore })
      : Response.json(
          { error: started.error },
          { status: started.status, headers: noStore },
        );
  }
  const input = assistInput.safeParse(body);
  if (!input.success)
    return Response.json(
      { error: "Unknown input." },
      { status: 400, headers: noStore },
    );
  if (!(await sendAssistInput(taskId, input.data)))
    return Response.json(
      { error: "It isn’t your turn: the agent is working." },
      { status: 409, headers: noStore },
    );
  return Response.json({ ok: true }, { headers: noStore });
}
