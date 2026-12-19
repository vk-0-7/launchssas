import { extractProduct, ProductAIError } from "~/server/product-ai";
import { z } from "zod";
import { auth } from "~/lib/auth";
import { websiteURL } from "~/lib/launch";
import { allow } from "~/server/rate-limit";

const MINUTE = 60 * 1000;

/** First hop of x-forwarded-for, as set by the hosting proxy. */
function clientIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function POST(req: Request) {
  const user = (await auth.api.getSession({ headers: req.headers }))?.user;
  // Guests fill the form before signing in, so they get AI too, with a
  // smaller allowance counted per IP.
  const who = user ? user.id : "ip:" + clientIp(req);
  const [burst, daily] = user ? [6, 60] : [3, 10];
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
  // Each request costs an OpenAI call: a short burst limit and a daily cap.
  if (!(await allow(`ai-burst:${who}`, burst, MINUTE)))
    return Response.json(
      { error: "Please wait a minute and try again." },
      { status: 429 },
    );
  if (!(await allow(`ai-day:${who}`, daily, 24 * 60 * MINUTE)))
    return Response.json(
      {
        error:
          "You’ve used AI a lot today. Fill in the details yourself or try tomorrow.",
      },
      { status: 429 },
    );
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
