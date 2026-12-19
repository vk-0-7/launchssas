import type { Prisma } from "@prisma/client";
import { BUNDLE_LAUNCH_CENTS } from "~/config/refunds";
import type { db } from "~/server/db";
import { dodo } from "~/server/dodo";

// The refund policy, as code. /refund-policy describes the same rules;
// change both together.
export { BUNDLE_LAUNCH_CENTS };

/** Task statuses that mean work on a directory has begun. */
const WORKED = ["running", "submitted", "live", "failed"];
/** Directories that count as delivered. */
const DELIVERED = ["submitted", "live"];

type Tx = Prisma.TransactionClient | typeof db;

export async function orderProgress(tx: Tx, orderId: string) {
  const rows = await tx.directoryTask.groupBy({
    by: ["status"],
    where: { orderId },
    _count: { _all: true },
    _sum: { attempts: true },
  });
  const started = rows.some(
    (row) => WORKED.includes(row.status) || (row._sum.attempts ?? 0) > 0,
  );
  const delivered = rows
    .filter((row) => DELIVERED.includes(row.status))
    .reduce((sum, row) => sum + row._count._all, 0);
  return { started, delivered };
}

export type OrderRefundFacts = {
  status: string;
  issue: string | null;
  completedAt: Date | null;
  directoryLimit: number;
  refundedCents: number;
  /** What the customer paid for the directories alone. */
  paidCents: number;
  started: boolean;
  delivered: number;
};

export type OrderRefundQuote =
  | { kind: "full"; cents: number; why: string }
  | { kind: "shortfall"; cents: number; missing: number; why: string }
  | { kind: "none"; why: string };

/** What the policy says a directory order is owed now. */
export function quoteOrderRefund(order: OrderRefundFacts): OrderRefundQuote {
  if (order.issue === "duplicate_after_payment")
    return {
      kind: "full",
      cents: order.paidCents,
      why: "Another order already has this website.",
    };
  if (order.paidCents <= 0) return { kind: "none", why: "A free order." };
  if (order.status !== "paid")
    return {
      kind: "none",
      why:
        order.status === "refunded"
          ? "Already refunded."
          : "This order wasn’t paid.",
    };
  if (!order.started)
    return {
      kind: "full",
      cents: order.paidCents - order.refundedCents,
      why: "Submissions haven’t started.",
    };
  if (!order.completedAt)
    return {
      kind: "none",
      why: "Submissions are in progress. Any shortfall is refunded when the order finishes.",
    };
  const missing = Math.max(0, order.directoryLimit - order.delivered);
  const owed =
    Math.round((order.paidCents * missing) / order.directoryLimit) -
    order.refundedCents;
  if (owed <= 0)
    return { kind: "none", why: "Delivered in full or already refunded." };
  return {
    kind: "shortfall",
    cents: owed,
    missing,
    why: `${missing} of ${order.directoryLimit} directories weren’t submitted.`,
  };
}

/** The directory share of a payment: all of it, or the bundle's remainder. */
export function directoryPaidCents(priceCents: number, bundled: boolean) {
  return bundled ? priceCents - BUNDLE_LAUNCH_CENTS : priceCents;
}

/**
 * Refunds part of a one-time payment. Dodo takes partial amounts per product
 * line, so the payment's product is looked up first.
 */
export async function partialRefund(
  paymentId: string,
  cents: number,
  reason: string,
) {
  const client = dodo();
  const payment = await client.payments.retrieve(paymentId);
  const line = payment.product_cart?.[0];
  if (!line) throw new Error("The payment has no product line to refund.");
  return client.refunds.create({
    payment_id: paymentId,
    currency: "USD",
    items: [{ item_id: line.product_id, amount: cents }],
    reason,
  });
}
