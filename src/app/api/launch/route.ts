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
import { BUNDLE_DIRECTORY_PLAN, LAUNCH_PLANS } from "~/config/pricing";
import { launchSchema, MIN_DIRECTORY_DESCRIPTION } from "~/lib/launch";
import { createOrder } from "~/server/directory/orders";
import { normalizeLaunchImage as normalize } from "~/server/launch-images";
import { siteKey } from "~/lib/site-key";
import { bookWeek, parsePickedWeek, PICK_WEEKS } from "~/server/schedule";
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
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
  const { week: weekInput, ...data } = parsed.data;
  const { plan, website } = data;
  const picked = weekInput ? parsePickedWeek(weekInput) : null;
  if (weekInput && picked === null)
    return fail(`Pick this week or one of the next ${PICK_WEEKS} weeks.`);
  const bundle = plan === "Bundle";
  const total = LAUNCH_PLANS[plan].cents;
  const planIdentifier =
    process.env["DODO_LAUNCH_" + plan.toUpperCase() + "_ID"]?.trim();
  if (bundle && data.details.description.length < MIN_DIRECTORY_DESCRIPTION)
    return fail(
      `Directories need a description of at least ${MIN_DIRECTORY_DESCRIPTION} characters.`,
    );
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
      const key = siteKey(website);
      await lockWebsite(tx, key);
      const blocking = await findBlockingLaunch(tx, key, userId);
      if (blocking) return blocking.published ? "listed" : "reserved";
      const week = await bookWeek(tx, { free: !total, picked });
      const created = await tx.productLaunch.create({
        data: {
          ...data,
          userId,
          total,
          scheduledWeek: new Date(week),
        },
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
    let orderId: string | null = null;
    if (bundle) {
      const { details } = data;
      const order = await createOrder(userId, {
        plan: BUNDLE_DIRECTORY_PLAN,
        website,
        name: data.name,
        tagline: data.tagline,
        description: details.description,
        category: details.category || "Other",
        logo: data.logo,
        screenshot: data.gallery[0] ?? "",
        details: {
          pricing: (details.price || details.pricing).slice(0, 40),
          tags: "",
          twitter: /^https?:\/\/(www\.)?(x|twitter)\.com\//i.test(
            details.social,
          )
            ? details.social
            : "",
          makerName: (session.user.name ?? "").trim().slice(0, 80),
        },
      });
      if (!order.ok) {
        // Release the website so they can launch it with another plan.
        await db.productLaunch.update({
          where: { id: product.id },
          data: { issue: "checkout_failed" },
        });
        return order.reason === "bad_image"
          ? fail("Upload a square logo and valid images.")
          : fail(
              "Directory submissions were already ordered for this website. Choose Premium instead.",
              409,
            );
      }
      orderId = order.id;
    }
    const checkout = await createDodoCheckout({
      productId: planIdentifier!,
      priceCents: total,
      email: session.user.email,
      name: session.user.name || session.user.email,
      returnPath: "/dashboard",
      cancelPath: "/dashboard/product/new",
      metadata: { launch_id: product.id, user_id: session.user.id },
    });
    // Saved together: the webhook finds the order through the shared checkout.
    const checkoutId = checkout.session_id;
    await db.$transaction(async (tx) => {
      await tx.productLaunch.update({
        where: { id: product.id },
        data: { checkoutId },
      });
      if (orderId)
        await tx.directoryOrder.update({
          where: { id: orderId },
          data: { checkoutId },
        });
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
