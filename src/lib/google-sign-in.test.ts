import { describe, expect, it, vi } from "vitest";
import {
  safeAuthReturnTo,
  signInReturnTo,
  signInFallbackURL,
  startGoogleSignIn,
} from "~/lib/google-sign-in";
import { authClient } from "~/lib/auth-client";

vi.mock("~/lib/auth-client", () => ({
  authClient: {
    signIn: { social: vi.fn().mockResolvedValue({ error: null }) },
  },
}));

describe("Google sign-in URLs", () => {
  it("returns both new and existing users to the launch form", async () => {
    await startGoogleSignIn("/dashboard/product/new");
    expect(authClient.signIn.social).toHaveBeenCalledWith({
      provider: "google",
      callbackURL: "/dashboard/product/new",
      newUserCallbackURL: "/dashboard/product/new",
      errorCallbackURL:
        "/sign-in?returnTo=%2Fdashboard%2Fproduct%2Fnew&authError=google",
    });
  });
  it("keeps internal callback paths and their query strings", () => {
    expect(safeAuthReturnTo("/dashboard?tab=listings")).toBe(
      "/dashboard?tab=listings",
    );
  });

  it("rejects absolute and protocol-relative callback URLs", () => {
    expect(safeAuthReturnTo("https://attacker.example")).toBe("/dashboard");
    expect(safeAuthReturnTo("//attacker.example")).toBe("/dashboard");
    expect(safeAuthReturnTo("/\\attacker.example")).toBe("/dashboard");
    expect(safeAuthReturnTo(null)).toBe("/dashboard");
  });

  it("builds a safe fallback route for OAuth failures", () => {
    expect(signInFallbackURL("/pricing", true)).toBe(
      "/sign-in?returnTo=%2Fpricing&authError=google",
    );
  });

  it("reads returnTo from the sign-in query string", () => {
    expect(signInReturnTo("returnTo=%2Fpricing")).toBe("/pricing");
    expect(signInReturnTo("returnTo=https%3A%2F%2Fattacker.example")).toBe(
      "/dashboard",
    );
  });
});
