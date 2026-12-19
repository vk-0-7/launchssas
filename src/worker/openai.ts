import { z } from "zod";
import { ServiceError, type AgentModel, type ModelTurn } from "./agent";

const responseSchema = z.object({
  status: z.string(),
  output: z.array(z.record(z.string(), z.unknown())),
  usage: z
    .object({
      input_tokens: z.number().catch(0),
      output_tokens: z.number().catch(0),
      input_tokens_details: z
        .object({ cached_tokens: z.number().catch(0) })
        .partial()
        .nullish()
        .catch(null),
    })
    .nullish()
    .catch(null),
});

/**
 * The agent's model on the OpenAI Responses API. Nothing is stored at
 * OpenAI (store: false); reasoning is passed back encrypted between turns.
 */
export function openAIModel({
  apiKey,
  model,
  fetcher = fetch,
}: {
  apiKey: string;
  model: string;
  fetcher?: typeof fetch;
}): AgentModel {
  return {
    async step(input, tools): Promise<ModelTurn> {
      let lastError = "";
      for (let attempt = 0; attempt < 3; attempt++) {
        const response = await fetcher("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + apiKey,
            "Content-Type": "application/json",
          },
          signal: AbortSignal.timeout(90_000),
          body: JSON.stringify({
            model,
            store: false,
            include: ["reasoning.encrypted_content"],
            reasoning: { effort: "low" },
            max_output_tokens: 4000,
            parallel_tool_calls: false,
            tool_choice: "auto",
            input,
            tools,
          }),
        });
        if (response.status === 429 || response.status >= 500) {
          lastError = `OpenAI ${response.status}`;
          await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
          continue;
        }
        // A bad key or a missing model fails every task, not just this one.
        if ([401, 403, 404].includes(response.status))
          throw new ServiceError(`OpenAI ${response.status}`);
        if (!response.ok) throw new Error(`OpenAI ${response.status}`);
        const body = responseSchema.parse(await response.json());
        const calls = body.output
          .filter((item) => item.type === "function_call")
          .map((item) => {
            let args: Record<string, unknown> = {};
            try {
              args = JSON.parse(String(item.arguments)) as Record<
                string,
                unknown
              >;
            } catch {
              // Leave args empty; the tool reports the problem.
            }
            return { id: String(item.call_id), name: String(item.name), args };
          });
        const text = body.output
          .filter((item) => item.type === "message")
          .flatMap(
            (item) => (item.content as { text?: string }[] | undefined) ?? [],
          )
          .map((part) => part.text ?? "")
          .join("");
        // Pass reasoning and calls back as-is (minus server ids, since nothing
        // is stored), so the next turn can continue.
        const items = body.output
          .filter(
            (item) =>
              item.type === "reasoning" ||
              item.type === "function_call" ||
              item.type === "message",
          )
          .map((item) => {
            if (item.type === "message")
              return { role: "assistant", content: text };
            if (item.type === "reasoning") return item;
            const { call_id, name, arguments: args } = item;
            return { type: "function_call", call_id, name, arguments: args };
          });
        const usage = body.usage
          ? {
              input: body.usage.input_tokens,
              cached: body.usage.input_tokens_details?.cached_tokens ?? 0,
              output: body.usage.output_tokens,
            }
          : undefined;
        return { calls, items, text, usage };
      }
      throw new ServiceError(lastError || "OpenAI did not respond.");
    },
  };
}
