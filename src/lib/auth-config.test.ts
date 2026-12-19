import { describe, expect, it } from "vitest";
import { authBaseURL, signInMethod, trustedOrigins } from "./auth-config";

describe("auth origin configuration", () => {
  it("uses the configured URL and trusts its www/apex twin", () => {
    expect(authBaseURL("production", "https://www.getlaunched.online/")).toBe("https://www.getlaunched.online");
    expect(trustedOrigins("production", "https://www.getlaunched.online")).toEqual(["https://www.getlaunched.online", "https://getlaunched.online"]);
  });

  it("requires a configured URL in production and falls back to localhost elsewhere", () => {
    expect(() => authBaseURL("production", undefined)).toThrow();
    expect(authBaseURL("development", undefined)).toBe("http://localhost:3000");
    expect(trustedOrigins("development", undefined)).toEqual(["http://localhost:3000"]);
  });

  it("names the sign-in method from the endpoint that made the session", () => {
    expect(signInMethod("/magic-link/verify")).toBe("email");
    expect(signInMethod("/callback/:id")).toBe("google");
    expect(signInMethod("/sign-in/social")).toBe("google");
    expect(signInMethod(undefined)).toBe("other");
  });
});
