import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { loadAdminProof } from "~/server/directory/admin";

export const dynamic = "force-dynamic";

/** The screenshot after the agent's last step, for any task. Admins only. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!isAdmin(user)) return new Response(null, { status: 404 });
  const { taskId } = await params;
  const proof = await loadAdminProof(taskId);
  if (!proof) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(proof), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
    },
  });
}
