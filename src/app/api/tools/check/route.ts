import { z } from "zod";
import { allow } from "~/server/rate-limit";
import { checkMetaTags, checkRobots } from "~/server/seo-tools";

const body = z.object({
  tool: z.enum(["meta", "robots"]),
  url: z.string().min(1).max(2000),
});

/** First hop of x-forwarded-for, as set by the hosting proxy. */
function clientIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown"
  );
}

/** Free SEO tools: each check fetches someone else's site, so cap it per visitor. */
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "Enter a website URL." }, { status: 400 });
  const ip = clientIp(request);
  if (
    !(await allow(`seo-tool:${ip}`, 20, 10 * 60 * 1000)) ||
    !(await allow(`seo-tool-day:${ip}`, 150, 24 * 60 * 60 * 1000))
  )
    return Response.json(
      { error: "Too many checks. Try again in a few minutes." },
      { status: 429 },
    );
  try {
    const { tool, url } = parsed.data;
    const report =
      tool === "meta" ? await checkMetaTags(url) : await checkRobots(url);
    return Response.json(report);
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "That page could not be checked.",
      },
      { status: 422 },
    );
  }
}
