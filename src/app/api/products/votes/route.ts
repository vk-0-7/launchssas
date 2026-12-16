import { auth } from "~/lib/auth";
import { votedProductIds } from "~/server/engagement";

export const dynamic = "force-dynamic";

/** Which of `?ids=a,b,c` the signed-in user has upvoted. */
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get("ids") ?? "")
    .split(",")
    .filter((id) => /^[a-z0-9]{1,40}$/i.test(id))
    .slice(0, 200);
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  const voted = user ? await votedProductIds(user.id, ids) : [];
  return Response.json(
    { voted },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
