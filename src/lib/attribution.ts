const AI_UTM_SOURCES: Array<[RegExp, string]> = [
  [/^(?:chatgpt|chatgpt\.com|openai)$/i, "ai_chatgpt"],
  [/^(?:perplexity|perplexity\.ai)$/i, "ai_perplexity"],
  [/^(?:claude|claude\.ai|anthropic)$/i, "ai_claude"],
  [/^(?:copilot|microsoft-copilot)$/i, "ai_copilot"],
  [/^(?:gemini|google-gemini)$/i, "ai_gemini"],
];

const AI_REFERRERS: Array<[RegExp, string]> = [
  [/(?:^|\.)chatgpt\.com$/i, "ai_chatgpt"],
  [/(?:^|\.)perplexity\.ai$/i, "ai_perplexity"],
  [/(?:^|\.)claude\.ai$/i, "ai_claude"],
  [/(?:^|\.)copilot\.microsoft\.com$/i, "ai_copilot"],
  [/(?:^|\.)gemini\.google\.com$/i, "ai_gemini"],
];

function referrerHost(referrer: string) {
  if (!referrer) return "";
  try {
    return new URL(referrer).hostname;
  } catch {
    return "";
  }
}

export function classifyAcquisitionSource(utmSource: string | null, referrer: string) {
  const source = utmSource?.trim() ?? "";
  for (const [pattern, label] of AI_UTM_SOURCES) if (pattern.test(source)) return label;

  const hostname = referrerHost(referrer);
  for (const [pattern, label] of AI_REFERRERS) if (pattern.test(hostname)) return label;

  if (source === "organic" || /(?:^|\.)(?:google|bing|duckduckgo|yahoo)\./i.test(hostname)) return "organic";
  return source || "direct";
}
