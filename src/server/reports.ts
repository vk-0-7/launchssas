import { z } from "zod";
import { db } from "~/server/db";

export const REPORT_REASONS = {
  spam: "Spam or self-promotion",
  inappropriate: "Offensive or inappropriate",
  broken: "Broken, misleading or a scam",
  other: "Something else",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export const reportInput = z.strictObject({
  targetType: z.enum(["launch", "comment"]),
  targetId: z.string().regex(/^[a-z0-9]{1,40}$/i),
  reason: z.enum(
    Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]],
  ),
  details: z.string().trim().max(500).default(""),
});
export type ReportInput = z.infer<typeof reportInput>;

const REPORTS_PER_DAY = 20;

export type ReportResult =
  | { ok: true; duplicate: boolean }
  | { ok: false; reason: "not_found" | "own_content" | "rate_limited" };

/** Files a report for the admins. Reporting the same thing twice is a no-op. */
export async function reportContent(
  reporterId: string,
  input: ReportInput,
): Promise<ReportResult> {
  const recent = await db.productReport.count({
    where: {
      reporterId,
      createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
  });
  if (recent >= REPORTS_PER_DAY) return { ok: false, reason: "rate_limited" };
  const target =
    input.targetType === "launch"
      ? await db.productLaunch.findFirst({
          where: { id: input.targetId, published: true },
          select: { id: true, userId: true },
        })
      : await db.productComment
          .findUnique({
            where: { id: input.targetId },
            select: { productId: true, userId: true },
          })
          .then((comment) =>
            comment ? { id: comment.productId, userId: comment.userId } : null,
          );
  if (!target) return { ok: false, reason: "not_found" };
  if (target.userId === reporterId) return { ok: false, reason: "own_content" };
  const { count } = await db.productReport.createMany({
    data: [
      {
        reporterId,
        productId: target.id,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        details: input.details || null,
      },
    ],
    skipDuplicates: true,
  });
  return { ok: true, duplicate: count === 0 };
}
