import { z } from "zod";
import { auth } from "~/lib/auth";
import { db } from "~/server/db";
import { dodo, dodoURL } from "~/server/dodo";
import { env } from "~/env";
export async function POST(req: Request) {
  const user = (await auth.api.getSession({ headers: req.headers }))?.user;
  if (!user)
    return Response.json(
      { error: "Sign in to manage billing." },
      { status: 401 },
    );
  const input = z
    .object({ id: z.string() })
    .safeParse(await req.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Choose an ad." }, { status: 400 });
  const booking = await db.adBooking.findFirst({
    where: {
      id: input.data.id,
      userId: user.id,
      subscriptionId: { not: null },
    },
  });
  if (!booking)
    return Response.json({ error: "Ad not found." }, { status: 404 });
  try {
    const client = dodo();
    const subscription = await client.subscriptions.retrieve(
      booking.subscriptionId!,
    );
    if (
      subscription.metadata.ad_id !== booking.id ||
      subscription.metadata.user_id !== user.id
    )
      throw new Error("Subscription ownership mismatch.");
    const result = await client.customers.customerPortal.create(
      subscription.customer.customer_id,
      {
        send_email: false,
        return_url: new URL("/dashboard/ads", env.NEXT_PUBLIC_APP_URL).href,
      },
    );
    return Response.json({ url: dodoURL.parse(result.link) });
  } catch {
    return Response.json(
      { error: "Billing portal could not open. Please try again." },
      { status: 502 },
    );
  }
}
