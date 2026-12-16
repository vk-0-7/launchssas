import sharp from "sharp";
import { db } from "~/server/db";

/**
 * The product's logo as a 128px PNG. Stored logos are WebP data URLs, which
 * most email clients won't display, so emails link here instead.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const product = /^[a-z0-9]{1,40}$/i.test(id)
    ? await db.productLaunch.findFirst({
        where: { id, published: true },
        select: { logo: true },
      })
    : null;
  const data = product?.logo.startsWith("data:image/")
    ? Buffer.from(product.logo.split(",")[1] ?? "", "base64")
    : null;
  if (!data) return new Response("Not found", { status: 404 });
  try {
    const png = await sharp(data)
      .resize(128, 128, { fit: "contain", background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
    return new Response(new Uint8Array(png), {
      headers: {
        "content-type": "image/png",
        "cache-control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
