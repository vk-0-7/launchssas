import { describe, expect, it } from "vitest";
import { compactViews } from "./agent";

const view = (n: number, size: number) =>
  `URL: https://dir.example/${n}\nTitle: Page ${n}\nElements:\n[1] button "Go"\n` +
  "x".repeat(size);

describe("shortening old page views", () => {
  it("leaves the prompt alone until the older views add up, then shortens them together", () => {
    const input: Record<string, string>[] = [
      { role: "developer", content: "rules" },
      { role: "user", content: "The directory's home page:\n" + view(0, 6000) },
      { type: "function_call_output", output: view(1, 6000) },
      { type: "function_call_output", output: "Filled." },
    ];
    // Older views: 6k + nothing else yet beyond the latest.
    expect(compactViews(input)).toBe(false);
    input.push({ type: "function_call_output", output: view(2, 6000) });
    expect(compactViews(input)).toBe(false);
    const before = JSON.stringify(input);
    input.push({ type: "function_call_output", output: view(3, 6000) });
    // Unchanged prompt so far (cacheable); now three older views pass 16k.
    expect(JSON.stringify(input).startsWith(before.slice(0, -1))).toBe(true);
    expect(compactViews(input)).toBe(true);
    expect(input[1]!.content!.length).toBeLessThan(300);
    expect(input[2]!.output).toMatch(/shortened\)$/);
    expect(input[4]!.output).toMatch(/shortened\)$/);
    // The latest view stays whole, and other outputs are untouched.
    expect(input[5]!.output).toBe(view(3, 6000));
    expect(input[3]!.output).toBe("Filled.");
    expect(input[0]!.content).toBe("rules");
    // Shortened views don't count again.
    input.push({ type: "function_call_output", output: view(4, 100) });
    expect(compactViews(input)).toBe(false);
  });
});
