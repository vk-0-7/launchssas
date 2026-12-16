import { describe, expect, it } from "vitest";
import { authBaseURL, trustedOrigins } from "./auth-config";

describe("auth origin configuration", () => {
  it("uses the configured URL and trusts its www/apex twin", () => {
    expect(authBaseURL("production", "https://www.listmysaas.com/")).toBe("https://www.listmysaas.com");
    expect(trustedOrigins("production", "https://www.listmysaas.com")).toEqual(["https://www.listmysaas.com", "https://listmysaas.com"]);
  });

  it("requires a configured URL in production and falls back to localhost elsewhere", () => {
    expect(() => authBaseURL("production", undefined)).toThrow();
    expect(authBaseURL("development", undefined)).toBe("http://localhost:3000");
    expect(trustedOrigins("development", undefined)).toEqual(["http://localhost:3000"]);
  });
});
