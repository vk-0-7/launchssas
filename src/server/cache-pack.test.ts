import { expect, it } from "vitest";
import { pack, unpack } from "./cache-pack";

it("keeps dates, maps, nulls and plain data", () => {
  const value = {
    at: new Date("2026-12-27T00:00:00Z"),
    none: null,
    rows: [{ launchedAt: new Date(5), details: { faq: ["a"] } }],
    counts: new Map([["ai", 3]]),
  };
  expect(unpack(pack(value))).toEqual(value);
  expect(unpack(pack(null))).toBeNull();
  expect(unpack(pack(undefined))).toBeUndefined();
  expect(unpack(pack(new Date(7)))).toEqual(new Date(7));
});
