import { describe, expect, it } from "vitest";
import { siteKey } from "./site-key";

describe("siteKey", () => {
  it("ignores scheme, www, case, query, fragment and trailing slashes", () => {
    for (const url of [
      "https://acme.com/",
      "http://acme.com",
      "https://www.ACME.com/?ref=x",
      "https://acme.com/#pricing",
      "https://acme.com//",
    ])
      expect(siteKey(url), url).toBe("acme.com");
  });
  it("keeps paths, subdomains and ports apart", () => {
    expect(siteKey("https://acme.com/tools/")).toBe("acme.com/tools");
    expect(siteKey("https://app.acme.com/")).toBe("app.acme.com");
    expect(siteKey("https://acme.com:8443/")).toBe("acme.com:8443");
  });
});
