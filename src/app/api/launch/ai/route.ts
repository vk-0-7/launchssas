import { extractProduct, ProductAIError } from "~/server/product-ai";
import { z } from "zod";
import { auth } from "~/lib/auth";
import { websiteURL } from "~/lib/launch";
const lastRequest = new Map<string, number>();
export async function POST(req: Request) {
  const user = (await auth.api.getSession({ headers: req.headers }))?.user;
  if (!user)
    return Response.json({ error: "Sign in to use AI." }, { status: 401 });
  const key = process.env.OPENAI_API_KEY;
  if (!key)
    return Response.json(
      { error: "AI isn’t configured. Enter the details manually." },
      { status: 503 },
    );
  const input = z
    .discriminatedUnion("mode", [
      z.object({ mode: z.literal("Fill"), website: websiteURL }),
      z.object({
        mode: z.enum(["Improve", "Shorter", "Punchier", "Story"]),
        description: z.string().trim().min(1).max(2000),
      }),
    ])
    .safeParse(await req.json().catch(() => null));
  if (!input.success)
    return Response.json(
      { error: "Enter a valid URL or description." },
      { status: 400 },
    );
  if (Date.now() - (lastRequest.get(user.id) ?? 0) < 5000)
    return Response.json(
      { error: "Please wait a few seconds." },
      { status: 429 },
    );
  lastRequest.set(user.id, Date.now());
  const data = input.data;
  try {
    return Response.json(await extractProduct(data));
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof ProductAIError
            ? error.message
            : "AI returned an invalid result. Your fields are unchanged.",
      },
      { status: error instanceof ProductAIError ? error.status : 502 },
    );
  }
}
