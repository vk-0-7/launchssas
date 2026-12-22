import { expect, it, vi } from "vitest";

vi.mock("~/env", () => ({
  env: { NEXT_PUBLIC_APP_URL: "https://getlaunched.test" },
}));
vi.mock("~/server/db", () => ({ db: {} }));

const { EXAMPLE_DIRECTORIES, exampleBoard, offerPlans } =
  await import("~/server/directory-offers");
const { SITE_CONFIG } = await import("~/server/directory/sites");

it("only shows real directories in the example", () => {
  const domains = new Set(SITE_CONFIG.map((site) => site.domain));
  for (const [domain] of EXAMPLE_DIRECTORIES)
    expect(domains.has(domain)).toBe(true);
  expect(exampleBoard().map((row) => row.name)).toContain("ManyTools");
});

it("links each plan to an order for the maker's website", () => {
  const { plans, plansUrl } = offerPlans({
    website: "https://acme.example/",
    upgradeOrderId: null,
  });
  expect(plans.map((plan) => [plan.name, plan.price])).toEqual([
    ["20 directories", "Free"],
    ["100 directories", "$49"],
    ["250 directories", "$99"],
  ]);
  expect(plans.find((plan) => plan.recommended)?.name).toBe("250 directories");
  expect(plans[2]!.url).toMatch(
    /\/directories\?submit=1&plan=growth&url=https%3A%2F%2Facme\.example%2F$/,
  );
  expect(plansUrl).toMatch(/\/directories#plans$/);
  // Someone with a free order upgrades it instead.
  const upgrade = offerPlans({ website: null, upgradeOrderId: "o1" });
  expect(upgrade.plans.map((plan) => plan.price)).toEqual(["$49", "$99"]);
  expect(upgrade.plansUrl).toMatch(/\/dashboard\/directories\/o1$/);
});
