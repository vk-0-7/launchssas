import { db } from "~/server/db";

/** A person's uploaded profile photo. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const profile = /^[a-z0-9_-]{1,64}$/i.test(id)
    ? await db.makerProfile.findUnique({
        where: { userId: id },
        select: { avatar: true },
      })
    : null;
  if (!profile?.avatar) return new Response("Not found", { status: 404 });
  return new Response(
    new Uint8Array(Buffer.from(profile.avatar.split(",")[1] ?? "", "base64")),
    {
      headers: {
        "content-type": "image/webp",
        "cache-control": "public, max-age=86400",
      },
    },
  );
}
