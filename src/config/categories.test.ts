import { describe, expect, it } from "vitest";
import { categoryFor, CATEGORIES } from "./categories";

describe("categoryFor", () => {
  it("maps names, slugs and aliases", () => {
    expect(categoryFor("AI").slug).toBe("ai");
    expect(categoryFor("developer-tools").slug).toBe("developer-tools");
    expect(categoryFor("DevTool").slug).toBe("developer-tools");
    expect(categoryFor("Analytics Tool").slug).toBe("analytics");
    expect(categoryFor("SEO").slug).toBe("marketing");
  });
  it("finds a category word inside longer text", () => {
    expect(categoryFor("AI writing assistant").slug).toBe("ai");
    expect(categoryFor("CRM for freelancers").slug).toBe("sales");
  });
  it("falls back to Other", () => {
    expect(categoryFor("").slug).toBe("other");
    expect(categoryFor("Gardening").slug).toBe("other");
  });
  it("has unique slugs and names", () => {
    expect(new Set(CATEGORIES.map((c) => c.slug)).size).toBe(CATEGORIES.length);
    expect(new Set(CATEGORIES.map((c) => c.name)).size).toBe(CATEGORIES.length);
  });
});
