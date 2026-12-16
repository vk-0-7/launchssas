import sharp from "sharp";

/**
 * Re-encodes an uploaded WebP data URL: logos must be square and become
 * 256px, screenshots fit in 1400x1000. Throws on anything else.
 */
export async function normalizeLaunchImage(data: string, logo: boolean) {
  const input = sharp(Buffer.from(data.split(",")[1]!, "base64"), {
    limitInputPixels: 1600 * 1600,
  });
  const meta = await input.metadata();
  if (meta.format !== "webp" || (logo && meta.width !== meta.height))
    throw new Error("Unsupported image.");
  const bytes = await input
    .resize(logo ? 256 : 1400, logo ? 256 : 1000, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp()
    .toBuffer();
  return "data:image/webp;base64," + bytes.toString("base64");
}
