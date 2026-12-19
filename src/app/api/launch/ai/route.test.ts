import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  fetch: vi.fn(),
  read: vi.fn(),
  media: vi.fn(),
  allow: vi.fn(),
}));
vi.mock("~/lib/auth", () => ({ auth: { api: { getSession: mocks.session } } }));
vi.mock("~/server/product-website", () => ({ readProductWebsite: mocks.read }));
vi.mock("~/server/product-media", () => ({ readWebsiteMedia: mocks.media }));
vi.mock("~/server/rate-limit", () => ({ allow: mocks.allow }));
import { POST } from "./route";
beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.fetch.mockReset();
  mocks.read.mockReset().mockResolvedValue({
    source: "Example is a product for builders.",
    icons: [],
    previews: [],
  });
  mocks.media.mockReset().mockResolvedValue({});
  mocks.allow.mockReset().mockResolvedValue(true);
  mocks.session.mockResolvedValue({ user: { id: randomUUID() } });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const request = () =>
  new Request("http://localhost/api/launch/ai", {
    method: "POST",
    body: JSON.stringify({ mode: "Fill", website: "example.com" }),
  });
const output = {
  name: "Example",
  tagline: "Build with Example",
  category: "Productivity",
  description: "A product for builders.",
  pricing: "Freemium",
  platforms: ["Web", "Mac"],
};
const response = () => ({
  status: "completed",
  output: [
    { type: "reasoning" },
    {
      type: "message",
      content: [{ type: "output_text", text: JSON.stringify(output) }],
    },
  ],
});
it("extracts structured website facts using a bounded request", async () => {
  mocks.fetch.mockResolvedValue(Response.json(response()));
  const res = await POST(request());
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(output);
  expect(mocks.read).toHaveBeenCalledWith("https://example.com/");
  const options = mocks.fetch.mock.calls[0]![1] as RequestInit;
  const body = JSON.parse(options.body as string) as {
    store: boolean;
    max_output_tokens: number;
    model: string;
  };
  expect(body.store).toBe(false);
  expect(body.max_output_tokens).toBe(1200);
  expect(body.model).toBe("gpt-6-luna");
});
it("drops unknown pricing and platforms the model returns", async () => {
  const odd = { ...output, pricing: "Cheap", platforms: ["Web", "Amiga"] };
  mocks.fetch.mockResolvedValue(
    Response.json({
      ...response(),
      output: [
        {
          type: "message",
          content: [{ type: "output_text", text: JSON.stringify(odd) }],
        },
      ],
    }),
  );
  const res = await POST(request());
  expect(await res.json()).toEqual({
    ...output,
    pricing: "",
    platforms: ["Web"],
  });
});
it("does not invoke OpenAI when the website cannot be read", async () => {
  mocks.read.mockRejectedValue(new Error("Website unavailable"));
  expect((await POST(request())).status).toBe(422);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("reports missing credentials", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  expect((await POST(request())).status).toBe(503);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("handles provider quota errors", async () => {
  mocks.fetch.mockResolvedValue(new Response("", { status: 429 }));
  expect((await POST(request())).status).toBe(429);
});
it("lets guests fill the form, with a smaller allowance per IP", async () => {
  mocks.session.mockResolvedValue(null);
  mocks.fetch.mockResolvedValue(Response.json(response()));
  const req = request();
  req.headers.set("x-forwarded-for", "203.0.113.9, 10.0.0.1");
  expect((await POST(req)).status).toBe(200);
  expect(mocks.allow).toHaveBeenCalledWith(
    "ai-burst:ip:203.0.113.9",
    3,
    60 * 1000,
  );
  expect(mocks.allow).toHaveBeenCalledWith(
    "ai-day:ip:203.0.113.9",
    10,
    24 * 60 * 60 * 1000,
  );
});
it("rejects incomplete model responses", async () => {
  mocks.fetch.mockResolvedValue(
    Response.json({ ...response(), status: "incomplete" }),
  );
  expect((await POST(request())).status).toBe(502);
});

it("returns downloaded media alongside AI facts without asking the model for image URLs", async () => {
  const media = {
    logo: "data:image/webp;base64,bG9nbw==",
    previewImage: "data:image/webp;base64,cHJldmlldw==",
  };
  mocks.media.mockResolvedValue(media);
  mocks.fetch.mockResolvedValue(Response.json(response()));
  const res = await POST(request());
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ...output, ...media });
});

it("stops before calling OpenAI once the user's limit is reached", async () => {
  mocks.allow.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  const response = await POST(request());
  expect(response.status).toBe(429);
  expect(mocks.fetch).not.toHaveBeenCalled();
  expect(mocks.read).not.toHaveBeenCalled();
});
