import sharp from "sharp";
import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { db } from "~/server/db";

/** The order's logo as a 512px PNG, for submitting by hand. Admins only. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!isAdmin(user)) return new Response(null, { status: 404 });
  const { id } = await params;
  const order = await db.directoryOrder.findUnique({
    where: { id },
    select: { logo: true, name: true },
  });
  if (!order) return new Response(null, { status: 404 });
  const png = await sharp(Buffer.from(order.logo.split(",")[1]!, "base64"))
    .resize(512, 512)
    .png()
    .toBuffer();
  const file = order.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "logo";
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="${file}-logo.png"`,
      "Cache-Control": "private, no-store",
    },
  });
}
