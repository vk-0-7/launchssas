import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { config, firstTouchFromRequest, middleware } from "./middleware";

const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

describe("canonical redirects", () => {
  beforeEach(() => { process.env.NEXT_PUBLIC_APP_URL = "https://www.getlaunched.online"; });
  afterEach(() => { process.env.NEXT_PUBLIC_APP_URL = originalAppUrl; });

  it("normalizes apex, HTTPS, casing, slash, and tracking parameters in one permanent redirect", () => {
    const request = new NextRequest("http://getlaunched.online/Pricing/?utm_source=test&plan=pro", { headers: { "x-forwarded-proto": "http" } });
    const response = middleware(request);
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://www.getlaunched.online/pricing?plan=pro");
    expect(decodeURIComponent(response.cookies.get("lms_first_touch")?.value ?? "")).toContain('"source":"test"');
  });
  it("keeps the case of maker profile IDs", () => {
    const id = "MWOkonYberYnuumotw4t7NffSjCM7HxW";
    expect(middleware(new NextRequest(`https://www.getlaunched.online/makers/${id}`)).headers.get("location")).toBeNull();
    expect(middleware(new NextRequest(`https://www.getlaunched.online/Makers/${id}`)).headers.get("location")).toBe(`https://www.getlaunched.online/makers/${id}`);
  });
  it("preserves attribution parameters on internal routes", () => {
    const response = middleware(new NextRequest("http://localhost:3000/sign-up?source=seo"));
    expect(response.headers.get("location")).toBeNull();
  });
  it("keeps high-frequency and asset routes outside middleware", () => {
    const matcher = config.matcher.join(" ");
    expect(matcher).toContain("api(?:/|$)");
    expect(matcher).toContain("dashboard(?:/|$)");
    expect(matcher).toContain("_next(?:/|$)");
    expect(matcher).toContain("ingest(?:/|$)");
  });
  it("classifies an organic referrer and a direct visit without UTM parameters", () => {
    expect(firstTouchFromRequest(new NextRequest("https://www.getlaunched.online/pricing", { headers: { referer: "https://www.google.com/search?q=getlaunched" } })).source).toBe("organic");
    expect(firstTouchFromRequest(new NextRequest("https://www.getlaunched.online/")).source).toBe("direct");
  });
  it("keeps AI search referrals separate from traditional organic traffic", () => {
    expect(firstTouchFromRequest(new NextRequest("https://www.getlaunched.online/?utm_source=chatgpt.com")).source).toBe("ai_chatgpt");
    expect(firstTouchFromRequest(new NextRequest("https://www.getlaunched.online/", { headers: { referer: "https://www.perplexity.ai/search/example" } })).source).toBe("ai_perplexity");
  });
});
