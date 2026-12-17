import { describe, expect, it } from "vitest";
import { classifyAcquisitionSource } from "./attribution";

describe("classifyAcquisitionSource", () => {
  it("classifies AI search UTM sources separately", () => {
    expect(classifyAcquisitionSource("chatgpt.com", "")).toBe("ai_chatgpt");
    expect(classifyAcquisitionSource("perplexity", "")).toBe("ai_perplexity");
  });

  it("classifies known AI referrers without campaign parameters", () => {
    expect(classifyAcquisitionSource(null, "https://claude.ai/new")).toBe("ai_claude");
    expect(classifyAcquisitionSource(null, "https://copilot.microsoft.com/chats/example")).toBe("ai_copilot");
  });

  it("keeps search, campaign, and direct traffic distinct", () => {
    expect(classifyAcquisitionSource(null, "https://www.google.com/search?q=getlaunched")).toBe("organic");
    expect(classifyAcquisitionSource("partner-launch", "")).toBe("partner-launch");
    expect(classifyAcquisitionSource(null, "")).toBe("direct");
  });
});
