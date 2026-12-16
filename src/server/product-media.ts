import sharp from "sharp";
import { decodeIco, isIco } from "icojs";
import { readPublicResource } from "./product-resource";

export async function normalizeWebsiteImage(bytes: Buffer, logo: boolean) {
  if (isIco(bytes)) {
    if (bytes.length < 6 || bytes.readUInt16LE(4) > 32)
      throw new Error("Invalid icon.");
    const icons = await decodeIco(bytes, "image/png");
    const icon = icons.sort(
      (a, b) => b.width * b.height - a.width * a.height,
    )[0];
    if (!icon) throw new Error("Empty icon.");
    bytes = Buffer.from(icon.buffer);
  }
  for (const quality of [85, 70, 50, 32]) {
    const output = await sharp(bytes, { limitInputPixels: 16_000_000 })
      .rotate()
      .resize(logo ? 256 : 1400, logo ? 256 : 1000, {
        fit: logo ? "contain" : "inside",
        withoutEnlargement: !logo,
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      })
      .webp({ quality })
      .toBuffer();
    const data = "data:image/webp;base64," + output.toString("base64");
    if (data.length < 570000) return data;
  }
  throw new Error("Image is too large.");
}
async function firstImage(urls: string[], logo: boolean) {
  for (const url of urls) {
    try {
      const resource = await readPublicResource(url, {
        accept: "image/*",
        maxBytes: 5_000_000,
        timeoutMs: 8000,
      });
      return await normalizeWebsiteImage(resource.bytes, logo);
    } catch (error) {
      if (process.env.MEDIA_DEBUG === "1")
        console.warn(
          "Website media import",
          logo ? "icon" : "preview",
          new URL(url).hostname,
          error instanceof Error ? error.message : "unavailable",
        );
      /* An unavailable image must not block text autofill. */
    }
  }
  return undefined;
}
export async function readWebsiteMedia(candidates: {
  icons: string[];
  previews: string[];
}) {
  const [logo, previewImage] = await Promise.all([
    firstImage(candidates.icons, true),
    firstImage(candidates.previews, false),
  ]);
  const missing = [!logo && "favicon", !previewImage && "preview image"].filter(
    Boolean,
  );
  return {
    ...(logo ? { logo } : {}),
    ...(previewImage ? { previewImage } : {}),
    ...(missing.length
      ? {
          mediaNotice: `We couldn’t find a usable ${missing.join(" or ")}. You can upload your own.`,
        }
      : {}),
  };
}
