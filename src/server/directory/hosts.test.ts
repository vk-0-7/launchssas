import { expect, it } from "vitest";
import { formHost } from "./hosts";

it("accepts the form builders directories host their submit forms on", () => {
  expect(formHost("https://acme.typeform.com/to/abc")).toBe(true);
  expect(formHost("https://tally.so/r/w4bc")).toBe(true);
  expect(formHost("https://docs.google.com/forms/d/e/x/viewform")).toBe(true);
  expect(formHost("https://airtable.com/appX/shrY")).toBe(true);
});

it("refuses everything else", () => {
  expect(formHost("https://docs.google.com/document/d/x")).toBe(false);
  expect(formHost("http://tally.so/r/w4bc")).toBe(false);
  expect(formHost("https://nottally.so/r/x")).toBe(false);
  expect(formHost("https://evil.example/typeform.com")).toBe(false);
  expect(formHost("not a url")).toBe(false);
});
