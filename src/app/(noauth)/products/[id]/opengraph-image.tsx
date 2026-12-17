import { ImageResponse } from "next/og";
import sharp from "sharp";
import { db } from "~/server/db";

export const alt = "Product launch on GetLaunched";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Satori can't draw WebP, so the stored logo is converted to PNG. */
async function logoPng(dataUrl: string) {
  try {
    const png = await sharp(Buffer.from(dataUrl.split(",")[1] ?? "", "base64"))
      .resize(240, 240, { fit: "contain", background: "#ffffff" })
      .png()
      .toBuffer();
    return "data:image/png;base64," + png.toString("base64");
  } catch {
    return null;
  }
}

export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = /^[a-z0-9]{1,40}$/i.test(id)
    ? await db.productLaunch.findFirst({
        where: { id, published: true },
        select: { name: true, tagline: true, logo: true },
      })
    : null;
  const logo = product ? await logoPng(product.logo) : null;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "linear-gradient(135deg, #fff7f0 0%, #f8f9fb 60%)",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 48 }}>
        {logo && (
          <img
            src={logo}
            width={180}
            height={180}
            alt=""
            style={{
              borderRadius: 40,
              boxShadow: "0 8px 30px rgba(19,25,39,0.15)",
            }}
          />
        )}
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div
            style={{
              fontSize: 76,
              fontWeight: 700,
              color: "#141927",
              letterSpacing: -2,
              lineHeight: 1.05,
            }}
          >
            {product?.name ?? "GetLaunched"}
          </div>
          <div
            style={{
              marginTop: 20,
              fontSize: 38,
              color: "#606a7e",
              lineHeight: 1.3,
            }}
          >
            {product?.tagline ?? "Discover and launch SaaS products"}
          </div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: 30,
          color: "#606a7e",
        }}
      >
        <div style={{ display: "flex", color: "#e9580b", fontWeight: 700 }}>
          GetLaunched
        </div>
        <div
          style={{
            display: "flex",
            padding: "14px 30px",
            borderRadius: 18,
            background: "#e9580b",
            color: "white",
            fontWeight: 600,
          }}
        >
          Upvote this launch
        </div>
      </div>
    </div>,
    size,
  );
}
