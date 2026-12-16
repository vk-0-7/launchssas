import { it, expect, vi } from "vitest";
import sharp from "sharp";
import { randomUUID } from "node:crypto";

vi.mock("~/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () => ({
        user: { id: "launch-test", email: "qa@example.com" },
      }),
    },
  },
}));
it.skipIf(!process.env.LAUNCH_TEST_DATABASE)(
  "publishes a free listing once and stores its compressed images",
  async () => {
    const url = process.env.LAUNCH_TEST_DATABASE!;
    expect(new URL(url).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", url);
    const { db } = await import("~/server/db");
    const { POST } = await import("~/app/api/launch/route");
    const website = "https://" + randomUUID() + ".example/";
    const logo =
      "data:image/webp;base64," +
      (await sharp("public/favicon.png").webp().toBuffer()).toString("base64");
    const request = () =>
      new Request("http://localhost/api/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          website,
          name: "Local Test",
          tagline: "Sample product",
          logo,
          gallery: [logo],
          details: { category: "Productivity" },
          plan: "Free",
          homepageAd: false,
        }),
      });
    try {
      const result = await POST(request());
      expect(result.status).toBe(200);
      const product = await db.productLaunch.findFirstOrThrow({
        where: { website },
      });
      expect(product.published).toBe(true);
      expect(product.gallery).toHaveLength(1);
      expect(await result.json()).toEqual({ url: "/products/" + product.id });
      expect(
        await db.catalogListing.findUnique({ where: { slug: product.id } }),
      ).toMatchObject({ website, category: "Productivity", featured: false });
      expect((await POST(request())).status).toBe(409);
    } finally {
      await db.catalogListing.deleteMany({ where: { website } });
      await db.productLaunch.deleteMany({
        where: { website, userId: "launch-test" },
      });
      vi.unstubAllEnvs();
    }
  },
);
