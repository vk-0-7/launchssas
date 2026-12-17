import { auth } from "~/lib/auth";
import {
  orderDetailsInput,
  updateOrderDetails,
} from "~/server/directory/orders";

const MESSAGES: Record<string, string> = {
  tagline: "Enter a tagline up to 80 characters.",
  description: "Enter a description of 20 to 2,000 characters.",
  twitter: "Enter a valid X link.",
  phone: "Enter a valid phone number, with the country code.",
};

/** The customer updates the details used for the remaining directories. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Send JSON." }, { status: 415 });
  const input = orderDetailsInput.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success)
    return Response.json(
      {
        error:
          MESSAGES[String(input.error.issues[0]?.path[0])] ??
          "Check your details.",
      },
      { status: 400 },
    );
  const { id } = await params;
  return (await updateOrderDetails(id, user.id, input.data))
    ? Response.json({ ok: true })
    : Response.json(
        { error: "This order is finished, so its details can’t change." },
        { status: 409 },
      );
}
