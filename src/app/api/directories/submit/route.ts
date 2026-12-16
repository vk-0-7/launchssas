import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "~/env";
import { db } from "~/server/db";

const HOUR = 60 * 60 * 1000;
const IP_LIMIT_PER_HOUR = 5;
const EMAIL_LIMIT_PER_DAY = 10;

/** The client IP as set by the hosting proxy (Vercel overwrites these headers). */
function clientIp(request: Request) {
  const candidates = [
    request.headers.get("x-forwarded-for")?.split(",")[0],
    request.headers.get("x-real-ip"),
  ];
  return candidates.map((value) => value?.trim()).find(Boolean) ?? null;
}

/** Salted so stored values can't be reversed into IP addresses. */
function hashIp(ip: string) {
  return createHash("sha256")
    .update((env.AUTH_SECRET ?? "") + ":directory-submit:" + ip)
    .digest("hex");
}

const inputSchema = z.strictObject({
  productName: z.string().trim().min(2).max(100),
  website: z
    .string()
    .trim()
    .max(500)
    .pipe(z.url({ protocol: /^https?$/ }))
    .refine((value) => {
      const url = new URL(value);
      return !url.username && !url.password;
    }),
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .transform((value) => value.toLowerCase()),
  directorySlug: z
    .string()
    .regex(/^[a-z0-9-]{1,100}$/)
    .optional(),
});

export async function POST(request: Request) {
  if (
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  ) {
    return NextResponse.json(
      { message: "Send your submission as JSON." },
      { status: 415 },
    );
  }

  const input = inputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      {
        message: "Enter a product name, website URL, and valid email address.",
      },
      { status: 400 },
    );
  }

  const { productName, email, directorySlug = "" } = input.data;
  const url = new URL(input.data.website);
  url.hash = "";
  const website = url.href;

  const ip = clientIp(request);
  const ipHash = ip ? hashIp(ip) : null;

  try {
    const now = Date.now();
    const [fromIp, fromEmail] = await Promise.all([
      ipHash
        ? db.directorySubmission.count({
            where: { ipHash, createdAt: { gte: new Date(now - HOUR) } },
          })
        : 0,
      db.directorySubmission.count({
        where: { email, createdAt: { gte: new Date(now - 24 * HOUR) } },
      }),
    ]);
    if (fromIp >= IP_LIMIT_PER_HOUR || fromEmail >= EMAIL_LIMIT_PER_DAY) {
      return NextResponse.json(
        { message: "Too many requests. Please try again later." },
        { status: 429, headers: { "Retry-After": "3600" } },
      );
    }

    if (
      directorySlug &&
      !(await db.catalogListing.findFirst({
        where: { slug: directorySlug, kind: "directory" },
        select: { slug: true },
      }))
    ) {
      return NextResponse.json(
        { message: "That directory is unavailable." },
        { status: 404 },
      );
    }

    await db.directorySubmission.createMany({
      data: [{ productName, website, email, directorySlug, ipHash }],
      skipDuplicates: true,
    });
    return NextResponse.json(
      { message: "Your request has been recorded." },
      { status: 202 },
    );
  } catch {
    return NextResponse.json(
      {
        message:
          "Submissions are temporarily unavailable. Please try again later.",
      },
      { status: 503 },
    );
  }
}
