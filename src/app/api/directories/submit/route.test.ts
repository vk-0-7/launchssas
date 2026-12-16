import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  count: vi.fn(),
  createMany: vi.fn(),
  findFirst: vi.fn(),
}));
vi.mock("~/server/db", () => ({
  db: {
    directorySubmission: {
      count: mocks.count,
      createMany: mocks.createMany,
    },
    catalogListing: { findFirst: mocks.findFirst },
  },
}));
vi.mock("~/env", () => ({ env: { AUTH_SECRET: "test-secret" } }));
import { POST } from "./route";

const submit = (ip = "203.0.113.7", email = "founder@example.com") =>
  POST(
    new Request("http://localhost/api/directories/submit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": ip + ", 10.0.0.1",
      },
      body: JSON.stringify({
        productName: "Example",
        website: "https://example.com",
        email,
      }),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.count.mockResolvedValue(0);
  mocks.createMany.mockResolvedValue({ count: 1 });
});

it("records a request with a hashed IP, never the raw address", async () => {
  const response = await submit();
  expect(response.status).toBe(202);
  const row = mocks.createMany.mock.calls[0]![0].data[0];
  expect(row.ipHash).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(row)).not.toContain("203.0.113.7");
});

it("rejects a sixth request from one IP within an hour", async () => {
  mocks.count.mockImplementation(({ where }) =>
    Promise.resolve(where.ipHash ? 5 : 0),
  );
  const response = await submit();
  expect(response.status).toBe(429);
  expect(response.headers.get("Retry-After")).toBe("3600");
  expect(mocks.createMany).not.toHaveBeenCalled();
});

it("rejects an email that has sent ten requests today", async () => {
  mocks.count.mockImplementation(({ where }) =>
    Promise.resolve(where.email ? 10 : 0),
  );
  expect((await submit("198.51.100.4")).status).toBe(429);
  expect(mocks.createMany).not.toHaveBeenCalled();
});

it("hashes the same IP the same way and different IPs differently", async () => {
  await submit("203.0.113.7");
  await submit("203.0.113.7", "other@example.com");
  await submit("198.51.100.4");
  const hashes = mocks.createMany.mock.calls.map(
    (call) => call[0].data[0].ipHash,
  );
  expect(hashes[0]).toBe(hashes[1]);
  expect(hashes[0]).not.toBe(hashes[2]);
});
