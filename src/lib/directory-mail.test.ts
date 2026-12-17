import { describe, expect, it } from "vitest";
import { classifyMail } from "./directory-mail";
import { csv } from "./csv";

const mail = (subject: string, text = "", from = "hi@dir.com", codes = []) =>
  classifyMail({ subject, text, from, codes });

describe("directory mail", () => {
  it("sorts mail by what it asks for", () => {
    expect(mail("Your website is live on Weblisty!")).toEqual({
      kind: "decision",
      approved: true,
    });
    expect(mail("Your submission was rejected")).toEqual({
      kind: "decision",
      approved: false,
    });
    expect(mail("Verify your SaaSLyra email").kind).toBe("verification");
    expect(mail("About your tool", "Could you send a logo?").kind).toBe(
      "reply",
    );
    expect(
      mail("About your tool", "Could you send a logo?", "noreply@dir.com").kind,
    ).toBe("other");
    expect(mail("Our weekly newsletter").kind).toBe("other");
  });
});

describe("csv", () => {
  it("quotes values and defuses spreadsheet formulas", () => {
    expect(csv([["a,b", 'say "hi"', "=1+1", 4]])).toBe(
      '"a,b","say ""hi""","\'=1+1","4"',
    );
  });
});
