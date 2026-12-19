import { describe, expect, it, vi } from "vitest";
import { openAIModel } from "./openai";

describe("OpenAI agent model", () => {
  it("sends tools without storing, returns calls and replays reasoning", async () => {
    const fetcher = vi.fn((_url: string, _init: RequestInit) =>
      Promise.resolve(
        Response.json({
          status: "completed",
          output: [
            {
              type: "reasoning",
              id: "rs_1",
              encrypted_content: "enc",
              summary: [],
            },
            {
              type: "function_call",
              id: "fc_1",
              call_id: "call_1",
              name: "click",
              arguments: '{"id":3}',
              status: "completed",
            },
          ],
        }),
      ),
    );
    const model = openAIModel({
      apiKey: "sk-test",
      model: "test-model",
      fetcher: fetcher as unknown as typeof fetch,
    });
    const turn = await model.step(
      [{ role: "user", content: "hi" }],
      [{ type: "function", name: "click" }],
    );
    expect(turn.calls).toEqual([
      { id: "call_1", name: "click", args: { id: 3 } },
    ]);
    expect(turn.items).toEqual([
      { type: "reasoning", id: "rs_1", encrypted_content: "enc", summary: [] },
      {
        type: "function_call",
        call_id: "call_1",
        name: "click",
        arguments: '{"id":3}',
      },
    ]);
    const body = JSON.parse(fetcher.mock.calls[0]![1].body as string) as Record<
      string,
      unknown
    >;
    expect(body).toMatchObject({
      model: "test-model",
      store: false,
      include: ["reasoning.encrypted_content"],
    });
    expect(turn.usage).toBeUndefined();
  });

  it("reports the tokens used, cached ones included", async () => {
    const fetcher = vi.fn(() =>
      Promise.resolve(
        Response.json({
          status: "completed",
          output: [],
          usage: {
            input_tokens: 5000,
            input_tokens_details: { cached_tokens: 3840 },
            output_tokens: 120,
            output_tokens_details: { reasoning_tokens: 64 },
          },
        }),
      ),
    );
    const model = openAIModel({
      apiKey: "sk-test",
      model: "test-model",
      fetcher: fetcher as unknown as typeof fetch,
    });
    expect((await model.step([], [])).usage).toEqual({
      input: 5000,
      cached: 3840,
      output: 120,
    });
  });

  it("retries rate limits and fails on other errors", async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(
        Response.json({ status: "completed", output: [] }),
      );
    const model = openAIModel({
      apiKey: "k",
      model: "m",
      fetcher: fetcher as unknown as typeof fetch,
    });
    const pending = model.step([], []);
    await vi.advanceTimersByTimeAsync(5000);
    expect((await pending).calls).toEqual([]);
    vi.useRealTimers();
    const failing = openAIModel({
      apiKey: "k",
      model: "m",
      fetcher: (() =>
        Promise.resolve(
          new Response("", { status: 401 }),
        )) as unknown as typeof fetch,
    });
    await expect(failing.step([], [])).rejects.toThrow("OpenAI 401");
  });
});
