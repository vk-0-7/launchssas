import sharp from "sharp";
import { auth } from "~/lib/auth";
import { adInput, AD_PRICE_CENTS } from "~/lib/ads";
import { db } from "~/server/db";
import { env } from "~/env";
import { createDodoCheckout } from "~/server/dodo";
export async function POST(req: Request) {
  const user = (await auth.api.getSession({ headers: req.headers }))?.user;
  if (!user)
    return Response.json({ error: "Sign in to advertise." }, { status: 401 });
  if (!req.headers.get("Content-Type")?.startsWith("application/json"))
    return Response.json({ error: "Send the ad as JSON." }, { status: 415 });
  if (Number(req.headers.get("Content-Length")) > 1450000)
    return Response.json({ error: "Use a smaller logo." }, { status: 413 });
  const input = adInput.safeParse(await req.json().catch(() => null));
  if (!input.success)
    return Response.json(
      {
        error:
          "Enter your website, product name and tagline, and agree to weekly renewal.",
      },
      { status: 400 },
    );
  const planIdentifier = process.env.DODO_AD_WEEKLY_PRODUCT_ID;
  if (
    !env.DODO_PAYMENTS_API_KEY ||
    !planIdentifier ||
    !env.DODO_PAYMENTS_WEBHOOK_KEY
  )
    return Response.json(
      {
        error:
          "Ad checkout is not configured yet. Your card has not been charged.",
      },
      { status: 503 },
    );
  let logo: string | null = null;
  let previewImage: string | null = null;
  if (input.data.logo) {
    try {
      logo =
        "data:image/webp;base64," +
        (
          await sharp(Buffer.from(input.data.logo.split(",")[1]!, "base64"), {
            limitInputPixels: 1600 * 1600,
          })
            .resize(256, 256, { fit: "contain" })
            .webp()
            .toBuffer()
        ).toString("base64");
    } catch {
      return Response.json(
        { error: "Upload a valid product logo." },
        { status: 400 },
      );
    }
  }
  if (input.data.previewImage) {
    try {
      previewImage =
        "data:image/webp;base64," +
        (
          await sharp(
            Buffer.from(input.data.previewImage.split(",")[1]!, "base64"),
            { limitInputPixels: 1600 * 1600 },
          )
            .resize(1400, 1000, { fit: "inside", withoutEnlargement: true })
            .webp()
            .toBuffer()
        ).toString("base64");
    } catch {
      return Response.json(
        { error: "Upload a valid preview image." },
        { status: 400 },
      );
    }
  }
  const { renewalConsent: _consent, ...data } = input.data;
  const booking = await db.adBooking.create({
    data: {
      ...data,
      logo,
      previewImage,
      userId: user.id,
      planIdentifier,
      priceCents: AD_PRICE_CENTS,
      renewalConsentAt: new Date(),
    },
  });
  try {
    const checkout = await createDodoCheckout({
      productId: planIdentifier,
      priceCents: AD_PRICE_CENTS,
      interval: "week",
      email: user.email,
      name: user.name || user.email,
      returnPath: "/dashboard/ads?checkout=complete",
      cancelPath: "/dashboard/ads/new?slot=" + data.slot,
      metadata: { ad_id: booking.id, user_id: user.id, slot: data.slot },
    });
    await db.adBooking.update({
      where: { id: booking.id },
      data: { checkoutId: checkout.session_id },
    });
    return Response.json({ url: checkout.checkout_url });
  } catch {
    await db.adBooking.update({
      where: { id: booking.id },
      data: { status: "checkout_failed" },
    });
    return Response.json(
      { error: "Checkout could not start. Please try again." },
      { status: 502 },
    );
  }
}
