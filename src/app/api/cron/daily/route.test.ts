import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  env: { CRON_SECRET: undefined as string | undefined },
  queueWeeklyDigest: vi.fn(),
  queueMakerReports: vi.fn(),
  deliverPendingEmails: vi.fn(),
  queueDirectoryOffers: vi.fn(() => Promise.resolve(4)),
  queueExistingMakerOffers: vi.fn(() => Promise.resolve(5)),
  deleteOldInboundEmail: vi.fn(() => Promise.resolve(3)),
}));
vi.mock("~/server/directory/inbox", () => ({
  deleteOldInboundEmail: mocks.deleteOldInboundEmail,
}));
vi.mock("~/server/rate-limit", () => ({
  deleteOldRateLimits: () => Promise.resolve(0),
}));
vi.mock("~/env", () => ({ env: mocks.env }));
vi.mock("~/server/badge-check", () => ({
  recheckBadges: () => Promise.resolve({ checked: 1, removed: 0 }),
}));
vi.mock("~/server/schedule", () => ({
  promoteDueLaunches: () => Promise.resolve(2),
}));
vi.mock("~/server/directory-offers", () => ({
  queueDirectoryOffers: mocks.queueDirectoryOffers,
  queueExistingMakerOffers: mocks.queueExistingMakerOffers,
}));
vi.mock("~/server/email-notifications", () => ({
  queueWeeklyDigest: mocks.queueWeeklyDigest,
  queueMakerReports: mocks.queueMakerReports,
  deliverPendingEmails: mocks.deliverPendingEmails,
}));
import { GET } from "./route";

const call = (authorization?: string) =>
  GET(
    new Request("http://localhost/api/cron/daily", {
      headers: authorization ? { authorization } : {},
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.env.CRON_SECRET = "cron-secret-0123456789";
  mocks.queueWeeklyDigest.mockResolvedValue({ queued: 2, reason: null });
  mocks.queueMakerReports.mockResolvedValue({ queued: 1, reason: null });
});

it("refuses to run without CRON_SECRET or the right bearer token", async () => {
  mocks.env.CRON_SECRET = undefined;
  expect((await call("Bearer anything")).status).toBe(503);
  mocks.env.CRON_SECRET = "cron-secret-0123456789";
  expect((await call()).status).toBe(401);
  expect((await call("Bearer cron-secret-0123456788")).status).toBe(401);
  expect(mocks.queueWeeklyDigest).not.toHaveBeenCalled();
});

it("queues the digest and reports and sends batches until the outbox is empty", async () => {
  mocks.deliverPendingEmails
    .mockResolvedValueOnce(new Array(50).fill({ status: "sent" }))
    .mockResolvedValueOnce([{ status: "sent" }])
    .mockResolvedValueOnce([]);
  const response = await call("Bearer cron-secret-0123456789");
  expect(await response.json()).toEqual({
    promoted: 2,
    badges: { checked: 1, removed: 0 },
    digest: { queued: 2, reason: null },
    reports: { queued: 1, reason: null },
    offers: 4,
    existingOffers: 5,
    delivered: 51,
    inboundDeleted: 3,
  });
  expect(mocks.deliverPendingEmails).toHaveBeenCalledTimes(3);
  expect(mocks.queueDirectoryOffers).toHaveBeenCalledTimes(1);
});
