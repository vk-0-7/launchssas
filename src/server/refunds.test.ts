import { describe, expect, it, vi } from "vitest";
import { quoteOrderRefund, type OrderRefundFacts } from "~/server/refunds";

vi.mock("~/server/db", () => ({ db: {} }));
vi.mock("~/server/dodo", () => ({ dodo: vi.fn() }));

describe("quoteOrderRefund", () => {
  const order: OrderRefundFacts = {
    status: "paid",
    issue: null,
    completedAt: null,
    directoryLimit: 100,
    refundedCents: 0,
    paidCents: 4900,
    started: false,
    delivered: 0,
  };
  it("refunds in full before work starts and for duplicates", () => {
    expect(quoteOrderRefund(order)).toMatchObject({
      kind: "full",
      cents: 4900,
    });
    expect(
      quoteOrderRefund({
        ...order,
        status: "pending_payment",
        issue: "duplicate_after_payment",
      }),
    ).toMatchObject({ kind: "full", cents: 4900 });
  });
  it("refunds nothing while submissions run", () => {
    expect(quoteOrderRefund({ ...order, started: true }).kind).toBe("none");
    expect(quoteOrderRefund({ ...order, status: "refunded" }).kind).toBe(
      "none",
    );
  });
  it("refunds the missed share once an order finishes", () => {
    const done = { ...order, started: true, completedAt: new Date() };
    expect(quoteOrderRefund({ ...done, delivered: 90 })).toMatchObject({
      kind: "shortfall",
      cents: 490,
      missing: 10,
    });
    expect(
      quoteOrderRefund({ ...done, delivered: 90, refundedCents: 490 }).kind,
    ).toBe("none");
    expect(quoteOrderRefund({ ...done, delivered: 100 }).kind).toBe("none");
  });
});
