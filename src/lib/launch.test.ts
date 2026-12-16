import { describe, it, expect } from "vitest";
import { websiteURL, detailsSchema, launchSchema, totalFor } from "./launch";
describe("launch editor", () => {
  it("accepts bare domains and rejects unsafe URLs", () => {
    expect(websiteURL.parse("example.com")).toBe("https://example.com/");
    for (const url of [
      "javascript:alert(1)",
      "https://user:pass@example.com",
      "localhost",
      "not a url",
    ])
      expect(websiteURL.safeParse(url).success).toBe(false);
  });
  it("restricts demo links", () => {
    expect(
      detailsSchema.safeParse({ video: "https://www.loom.com/share/demo" })
        .success,
    ).toBe(true);
    expect(
      detailsSchema.safeParse({ video: "https://notloom.com/share/demo" })
        .success,
    ).toBe(false);
  });
  it("charges once for included ads", () => {
    expect(totalFor("Free", false)).toBe(0);
    expect(totalFor("Free", true)).toBe(19);
    expect(totalFor("Premium", true)).toBe(58);
    expect(totalFor("Growth", true)).toBe(217);
    expect(totalFor("Takeover", true)).toBe(335);
  });
  it("checks fields before saving", () => {
    const valid = {
      website: "example.com",
      name: "Example",
      tagline: "A test",
      logo: "data:image/webp;base64,ZWc=",
      details: {},
      gallery: [],
      plan: "Free",
      homepageAd: false,
    };
    expect(launchSchema.safeParse(valid).success).toBe(true);
    for (const invalid of [
      { name: " " },
      { tagline: "a".repeat(81) },
      { gallery: Array(7).fill(valid.logo) },
      { logo: "" },
      { details: { description: "a".repeat(2001) } },
    ])
      expect(launchSchema.safeParse({ ...valid, ...invalid }).success).toBe(
        false,
      );
  });
});
