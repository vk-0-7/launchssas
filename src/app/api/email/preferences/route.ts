import { z } from "zod";
import { auth } from "~/lib/auth";
import {
  getEmailPreferences,
  setEmailPreferences,
} from "~/server/email-notifications";

const changes = z
  .object({
    comments: z.boolean(),
    milestones: z.boolean(),
    digest: z.boolean(),
    reports: z.boolean(),
    offers: z.boolean(),
  })
  .partial()
  .strict();

async function currentUser(request: Request) {
  return (await auth.api.getSession({ headers: request.headers }))?.user;
}

export async function GET(request: Request) {
  const user = await currentUser(request);
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });
  return Response.json(await getEmailPreferences(user.id));
}

export async function PUT(request: Request) {
  const user = await currentUser(request);
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Send JSON." }, { status: 415 });
  const input = changes.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Invalid settings." }, { status: 400 });
  return Response.json(await setEmailPreferences(user.id, input.data));
}
