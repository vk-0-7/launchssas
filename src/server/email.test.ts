import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as SesSdk from "@aws-sdk/client-sesv2";

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  client: vi.fn(),
  allow: vi.fn(() => Promise.resolve(true)),
  env: {
    AUTH_EMAIL_FROM: "GetLaunched <login@example.com>" as string | undefined,
    AWS_REGION: undefined as string | undefined,
    SES_OUTBOUND_REGION: undefined as string | undefined,
    SES_CONFIGURATION_SET: undefined as string | undefined,
  },
}));

vi.mock("~/env", () => ({ env: mocks.env }));
vi.mock("~/server/rate-limit", () => ({ allow: mocks.allow }));
vi.mock("@aws-sdk/client-sesv2", async (original) => ({
  ...(await original<typeof SesSdk>()),
  SESv2Client: class {
    constructor(options: unknown) {
      mocks.client(options);
    }
    send = mocks.send;
  },
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  mocks.env.AUTH_EMAIL_FROM = "GetLaunched <login@example.com>";
  mocks.env.AWS_REGION = undefined;
  mocks.env.SES_OUTBOUND_REGION = undefined;
  mocks.env.SES_CONFIGURATION_SET = undefined;
  mocks.send.mockReset().mockResolvedValue({ MessageId: "ses-message-id" });
  mocks.allow.mockResolvedValue(true);
});

it("refuses a sign-in link once the address hit its hourly limit", async () => {
  mocks.allow.mockResolvedValueOnce(false);
  const { sendSignInEmail } = await import("./email");
  await expect(
    sendSignInEmail({ email: "Member@Example.com", url: "https://x" }),
  ).rejects.toMatchObject({ status: "TOO_MANY_REQUESTS" });
  expect(mocks.allow).toHaveBeenCalledWith(
    "magic-link:member@example.com",
    5,
    3_600_000,
  );
  expect(mocks.send).not.toHaveBeenCalled();
});

const message = {
  email: "member@example.com",
  url: "https://example.com/api/auth/magic-link/verify?token=test-token",
};

describe("Amazon SES magic links", () => {
  it("sends the verification link through SES with the workspace region and configuration set", async () => {
    mocks.env.SES_OUTBOUND_REGION = "ap-south-1";
    mocks.env.AWS_REGION = "us-east-1";
    mocks.env.SES_CONFIGURATION_SET = "auth-events";
    const { sendSignInEmail } = await import("./email");
    await sendSignInEmail(message);

    expect(mocks.client).toHaveBeenCalledWith({ region: "ap-south-1" });
    const command = mocks.send.mock.calls[0]![0] as {
      input: SesSdk.SendEmailCommandInput;
    };
    expect(command.input).toMatchObject({
      ConfigurationSetName: "auth-events",
      FromEmailAddress: mocks.env.AUTH_EMAIL_FROM,
      Destination: { ToAddresses: [message.email] },
      Content: {
        Simple: {
          Subject: { Charset: "UTF-8", Data: "Sign in to GetLaunched" },
          Body: {
            Text: {
              Charset: "UTF-8",
              Data: expect.stringContaining(message.url),
            },
          },
        },
      },
    });
    expect(command.input.Content?.Simple?.Body?.Text?.Data).toContain(
      "within 10 minutes",
    );
  });

  it.each([
    ["us-west-2", "us-west-2"],
    [undefined, "ap-south-1"],
  ])(
    "uses AWS_REGION %s or the workspace default",
    async (awsRegion, region) => {
      mocks.env.AWS_REGION = awsRegion;
      const { sendSignInEmail } = await import("./email");
      await sendSignInEmail(message);
      expect(mocks.client).toHaveBeenCalledWith({ region });
    },
  );

  it("does not attempt delivery without a configured sender", async () => {
    mocks.env.AUTH_EMAIL_FROM = undefined;
    const { sendSignInEmail } = await import("./email");
    await expect(sendSignInEmail(message)).rejects.toThrow("unavailable");
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it.each([
    "GetLaunched <login@your-verified-domain.com>",
    "not-an-email-address",
  ])(
    "does not attempt delivery with a placeholder or invalid sender %s",
    async (sender) => {
      mocks.env.AUTH_EMAIL_FROM = sender;
      const { sendSignInEmail, isEmailSignInConfigured } =
        await import("./email");
      expect(isEmailSignInConfigured()).toBe(false);
      await expect(sendSignInEmail(message)).rejects.toThrow("unavailable");
      expect(mocks.send).not.toHaveBeenCalled();
    },
  );

  it("propagates rejected delivery without reporting success", async () => {
    mocks.send.mockRejectedValue(new Error("SES rejected delivery"));
    const { sendSignInEmail } = await import("./email");
    await expect(sendSignInEmail(message)).rejects.toThrow(
      "SES rejected delivery",
    );
  });

  it("rejects responses without an SES message ID", async () => {
    mocks.send.mockResolvedValue({});
    const { sendSignInEmail } = await import("./email");
    await expect(sendSignInEmail(message)).rejects.toThrow("did not accept");
  });
});
