import sharp from "sharp";
import { createDodoCheckout } from "~/server/dodo";
import { env } from "~/env";
import { auth } from "~/lib/auth";
import { db } from "~/server/db";
import {
  findBlockingLaunch,
  isUniqueViolation,
  lockWebsite,
  publishWith,
} from "~/server/publish";
import { launchSchema, includesAd, totalFor } from "~/lib/launch";
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
async function normalize(data: string, logo: boolean) {
  const input = sharp(Buffer.from(data.split(",")[1]!, "base64"), {
    limitInputPixels: 1600 * 1600,
  });
  const meta = await input.metadata();
  if (meta.format !== "webp" || (logo && meta.width !== meta.height))
    throw new Error();
  const bytes = await input
    .resize(logo ? 256 : 1400, logo ? 256 : 1000, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp()
    .toBuffer();
  return "data:image/webp;base64," + bytes.toString("base64");
}
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return fail("Sign in to launch a product.", 401);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return fail("Use JSON.", 415);
  if (Number(request.headers.get("content-length")) > 4200000)
    return fail("Use smaller images.", 413);
  const parsed = launchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return fail("Check your product details, video link and images.");
  const data = parsed.data;
  const { plan, website } = data;
  const ad = data.homepageAd && !includesAd(plan);
  const total = totalFor(plan, ad);
  const planIdentifier =
    process.env[
      "DODO_LAUNCH_" + plan.toUpperCase() + (ad ? "_AD" : "") + "_ID"
    ];
  if (
    total &&
    (!planIdentifier ||
      !env.DODO_PAYMENTS_API_KEY ||
      !env.DODO_PAYMENTS_WEBHOOK_KEY)
  )
    return fail(
      "This checkout isn’t configured yet. You can still launch free.",
      503,
    );
  try {
    data.logo = await normalize(data.logo, true);
    for (const [index, image] of data.gallery.entries())
      data.gallery[index] = await normalize(image, false);
  } catch {
    return fail("Upload a square logo and valid images.");
  }
  const userId = session.user.id;
  let product: { id: string } | "listed" | "reserved";
  try {
    // Check and insert under a per-website lock so two people can't claim the
    // same website at once. Free launches publish inside the same transaction.
    product = await db.$transaction(async (tx) => {
      await lockWebsite(tx, website);
      const blocking = await findBlockingLaunch(tx, website, userId);
      if (blocking) return blocking.published ? "listed" : "reserved";
      const created = await tx.productLaunch.create({
        data: { ...data, homepageAd: ad || includesAd(plan), userId, total },
        select: { id: true },
      });
      if (!total) await publishWith(tx, created.id);
      return created;
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    product = "listed";
  }
  if (product === "listed") return fail("This website is already listed.", 409);
  if (product === "reserved")
    return fail(
      "Someone else is already launching this website. Contact us if it’s yours.",
      409,
    );
  if (!total) return Response.json({ url: "/products/" + product.id });
  try {
    const checkout = await createDodoCheckout({
      productId: planIdentifier!,
      priceCents: total * 100,
      email: session.user.email,
      name: session.user.name || session.user.email,
      returnPath: "/dashboard",
      cancelPath: "/dashboard/product/new",
      metadata: { launch_id: product.id, user_id: session.user.id },
    });
    await db.productLaunch.update({
      where: { id: product.id },
      data: { checkoutId: checkout.session_id },
    });
    return Response.json({ url: checkout.checkout_url });
  } catch {
    // Keep the row for support, but release the website reservation.
    await db.productLaunch.update({
      where: { id: product.id },
      data: { issue: "checkout_failed" },
    });
  }
  return fail("Checkout couldn’t start. Please try again.", 502);
}
