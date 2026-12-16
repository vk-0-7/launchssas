import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "~/server/db";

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

  try {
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
      data: [{ productName, website, email, directorySlug }],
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
