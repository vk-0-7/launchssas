import { auth } from "~/lib/auth";
import { loadProof } from "~/server/directory/dashboard";

/** The screenshot taken after a submission. Only for the order's owner. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; task: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  const { id, task } = await params;
  const proof = user && (await loadProof(id, task, user.id));
  if (!proof) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(proof), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
