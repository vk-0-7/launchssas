import { describe, it, expect } from "vitest";
import {
  websiteURL,
  detailsSchema,
  detailsError,
  launchSchema,
  totalFor,
} from "./launch";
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
  it("maps old free-text pricing onto a model and keeps the price", () => {
    expect(detailsSchema.parse({ pricing: "$9/mo" })).toMatchObject({
      pricing: "Paid",
      price: "$9/mo",
    });
    expect(detailsSchema.parse({ pricing: "Freemium" })).toMatchObject({
      pricing: "Freemium",
      price: "",
    });
    expect(
      detailsSchema.parse({ pricing: "Paid", price: "From $5" }),
    ).toMatchObject({ pricing: "Paid", price: "From $5" });
  });
  it("checks store links, platforms and the FAQ", () => {
    const ok = detailsSchema.parse({
      appStore: "https://apps.apple.com/app/id1",
      playStore: "https://play.google.com/store/apps/details?id=x",
      github: "github.com/me/repo",
      platforms: ["iOS", "Web", "iOS"],
      faq: [
        { question: "Is it free?", answer: "Yes." },
        { question: " ", answer: "" },
      ],
    });
    expect(ok.platforms).toEqual(["Web", "iOS"]);
    expect(ok.github).toBe("https://github.com/me/repo");
    expect(ok.faq).toEqual([{ question: "Is it free?", answer: "Yes." }]);
    expect(detailsError({ appStore: "https://evil.example/app" })).toMatch(
      /App Store/,
    );
    expect(detailsError({ platforms: ["Amiga"] })).toBeTruthy();
    expect(detailsError({ faq: [{ question: "Why?", answer: "" }] })).toMatch(
      /FAQ/,
    );
    expect(detailsError({})).toBe("");
  });
});
