import { it, expect } from "vitest";
import {
  isPublicAddress,
  readProductWebsite,
  websiteMediaCandidates,
} from "./product-website";
it("rejects private, loopback, link-local, multicast and mapped private addresses", () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.1.1",
    "192.168.1.1",
    "172.16.0.1",
    "169.254.169.254",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "224.0.0.1",
  ])
    expect(isPublicAddress(ip), ip).toBe(false);
  expect(isPublicAddress("1.1.1.1")).toBe(true);
});
it("cannot fetch an internal URL", async () => {
  await expect(readProductWebsite("http://127.0.0.1/")).rejects.toThrow(
    "public website",
  );
});

it("resolves relative favicon and preview URLs against the final page URL", () => {
  const media = websiteMediaCandidates(
    `<link rel="shortcut icon" href="/small.ico"><link rel="apple-touch-icon" href="/apple.png"><meta property="og:image" content="../cover.png"><meta name="twitter:image" content="//cdn.example.com/card.png">`,
    "https://example.com/products/start",
  );
  expect(media.icons).toEqual([
    "https://example.com/apple.png",
    "https://example.com/small.ico",
    "https://example.com/favicon.ico",
  ]);
  expect(media.previews).toEqual([
    "https://example.com/cover.png",
    "https://cdn.example.com/card.png",
  ]);
});
it("ignores non-HTTP image URLs and supplies the favicon fallback", () => {
  const media = websiteMediaCandidates(
    `<link rel="icon" href="javascript:alert(1)"><meta property="og:image" content="file:///etc/passwd">`,
    "https://example.com",
  );
  expect(media.icons).toEqual(["https://example.com/favicon.ico"]);
  expect(media.previews).toEqual([]);
});
