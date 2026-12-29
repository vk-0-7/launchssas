import { expect, it, vi } from "vitest";

vi.mock("~/env", () => ({
  env: { NEXT_PUBLIC_APP_URL: "https://getlaunched.test" },
}));
vi.mock("~/server/db", () => ({ db: {} }));

const { FEATURED_DIRECTORIES, featuredDirectories, previewOffer } =
  await import("~/server/directory-offers");

it("finds every featured directory in the catalog", () => {
  expect(featuredDirectories()).toHaveLength(FEATURED_DIRECTORIES.length);
});

it.each(["launch", "free_done", "existing"] as const)(
  "shows directories and the full list, never prices or our service (%s)",
  async (trigger) => {
    const email = await previewOffer(trigger);
    for (const body of [email.html, email.text]) {
      expect(body).toContain("Product Hunt");
      expect(body).toContain("DR 2 to DR 37 in 1 month");
      expect(body).toContain("Check 300+ more directories");
      expect(body).toContain("/directories#all-directories");
    }
    expect(email.subject + email.text).not.toMatch(
      /\$|price|plan|free|\bbuy|\bpay|purchase|submit|submission|order/i,
    );
  },
);
