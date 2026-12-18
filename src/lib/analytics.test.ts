import { describe, expect, it } from "vitest";
import { scrubAnalyticsUrl } from "./analytics";

describe("scrubAnalyticsUrl", () => {
  it("drops admin and API page views", () => {
    expect(scrubAnalyticsUrl("https://x.example/admin?tab=ads")).toBeNull();
    expect(scrubAnalyticsUrl("https://x.example/admin/blog/1")).toBeNull();
    expect(scrubAnalyticsUrl("https://x.example/api/x")).toBeNull();
  });
  it("strips signed links and tokens", () => {
    expect(
      scrubAnalyticsUrl("https://x.example/unsubscribe?u=user&s=sig&t=all"),
    ).toBe("https://x.example/unsubscribe");
    expect(
      scrubAnalyticsUrl("https://x.example/sign-in?returnTo=%2Fdashboard"),
    ).toBe("https://x.example/sign-in");
    expect(scrubAnalyticsUrl("https://x.example/x?token=abc&ref=hn")).toBe(
      "https://x.example/x?ref=hn",
    );
  });
  it("leaves ordinary pages alone", () => {
    expect(scrubAnalyticsUrl("https://x.example/products/abc?tab=1")).toBe(
      "https://x.example/products/abc?tab=1",
    );
    expect(scrubAnalyticsUrl("https://x.example/administrator")).toBe(
      "https://x.example/administrator",
    );
  });
});
