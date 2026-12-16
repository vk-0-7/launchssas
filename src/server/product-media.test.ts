import sharp from "sharp";
import { encodeIco } from "icojs";
import { beforeEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("./product-resource", () => ({ readPublicResource: mocks.read }));
import { normalizeWebsiteImage, readWebsiteMedia } from "./product-media";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockReset();
});
const png = () =>
  sharp({
    create: { width: 80, height: 40, channels: 4, background: "orange" },
  })
    .png()
    .toBuffer();
const metadata = (data: string) =>
  sharp(Buffer.from(data.split(",")[1]!, "base64")).metadata();
it("converts downloaded icons into square WebP files accepted by submission", async () => {
  const data = await normalizeWebsiteImage(await png(), true);
  expect(data).toMatch(/^data:image\/webp;base64,/);
  expect(await metadata(data)).toMatchObject({
    width: 256,
    height: 256,
    format: "webp",
  });
});
it("decodes .ico favicons and SVG icons", async () => {
  const ico = Buffer.from(
    await encodeIco([
      {
        buffer: await sharp(await png())
          .resize(32, 32)
          .png()
          .toBuffer(),
      },
    ]),
  );
  expect(await metadata(await normalizeWebsiteImage(ico, true))).toMatchObject({
    width: 256,
    height: 256,
  });
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="orange"/></svg>',
  );
  expect(await metadata(await normalizeWebsiteImage(svg, true))).toMatchObject({
    width: 256,
    height: 256,
  });
});
it("preserves preview aspect ratio and bounds the dimensions", async () => {
  const image = await sharp({
    create: { width: 1800, height: 900, channels: 3, background: "blue" },
  })
    .png()
    .toBuffer();
  const output = await normalizeWebsiteImage(image, false);
  expect(await metadata(output)).toMatchObject({
    width: 1400,
    height: 700,
    format: "webp",
  });
  expect(output.length).toBeLessThan(570000);
});
it("falls back to the next image and does not fail text autofill for broken media", async () => {
  mocks.read
    .mockRejectedValueOnce(new Error("not found"))
    .mockResolvedValueOnce({ bytes: await png() })
    .mockResolvedValueOnce({ bytes: await png() });
  const media = await readWebsiteMedia({
    icons: ["https://example.com/broken.ico", "https://example.com/icon.png"],
    previews: [],
  });
  expect(media.logo).toMatch(/^data:image\/webp;base64,/);
  expect(media.previewImage).toBeUndefined();
  expect(media.mediaNotice).toContain("preview image");
});
it("does not accept HTML returned in place of an image", async () => {
  mocks.read.mockResolvedValue({ bytes: Buffer.from("<html>Blocked</html>") });
  const media = await readWebsiteMedia({
    icons: ["https://example.com/icon"],
    previews: ["https://example.com/card"],
  });
  expect(media.logo).toBeUndefined();
  expect(media.previewImage).toBeUndefined();
});
