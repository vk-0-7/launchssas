import { describe, expect, it } from "vitest";
import { pricingModelFor } from "./product-fields";

describe("pricingModelFor", () => {
  it("keeps the fixed models", () => {
    expect(pricingModelFor("freemium")).toBe("Freemium");
    expect(pricingModelFor("Open source")).toBe("Open source");
  });
  it("maps old free-text pricing", () => {
    expect(pricingModelFor("Free + paid")).toBe("Freemium");
    expect(pricingModelFor("14-day free trial")).toBe("Free trial");
    expect(pricingModelFor("$9/mo")).toBe("Paid");
    expect(pricingModelFor("Free forever")).toBe("Free");
    expect(pricingModelFor("MIT, open-source")).toBe("Open source");
    expect(pricingModelFor("ask us")).toBe("");
  });
});
