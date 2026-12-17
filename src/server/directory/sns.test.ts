import { createSign, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isSnsUrl, stringToSign, verifySns, type SnsMessage } from "./sns";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
const topic = "arn:aws:sns:us-east-1:123456789012:lms-inbound";

function signed(overrides: Partial<SnsMessage> = {}): SnsMessage {
  const message: SnsMessage = {
    Type: "Notification",
    MessageId: "m-1",
    TopicArn: topic,
    Message: '{"notificationType":"Received"}',
    Timestamp: new Date().toISOString(),
    SignatureVersion: "2",
    Signature: "",
    SigningCertURL:
      "https://sns.us-east-1.amazonaws.com/SimpleNotificationService-abc.pem",
    ...overrides,
  };
  message.Signature = createSign("RSA-SHA256")
    .update(stringToSign(message))
    .sign(privateKey, "base64");
  return message;
}

describe("SNS signatures", () => {
  const fetchCert = () => Promise.resolve(pem);
  it("accepts a correctly signed message from the topic", async () => {
    expect(await verifySns(signed(), topic, fetchCert)).toBe(true);
  });
  it("rejects tampering, other topics, old messages and foreign certificate hosts", async () => {
    const tampered = { ...signed(), Message: '{"x":1}' };
    expect(await verifySns(tampered, topic, fetchCert)).toBe(false);
    expect(
      await verifySns(signed({ TopicArn: topic + "-other" }), topic, fetchCert),
    ).toBe(false);
    expect(await verifySns(signed(), topic + "-other", fetchCert)).toBe(false);
    expect(
      await verifySns(
        signed({
          Timestamp: new Date(Date.now() - 2 * 3600_000).toISOString(),
        }),
        topic,
        fetchCert,
      ),
    ).toBe(false);
    expect(
      await verifySns(
        signed({ SigningCertURL: "https://evil.example/cert.pem" }),
        topic,
        fetchCert,
      ),
    ).toBe(false);
  });
  it("only trusts sns.<region>.amazonaws.com over HTTPS", () => {
    expect(isSnsUrl("https://sns.eu-west-1.amazonaws.com/x")).toBe(true);
    expect(isSnsUrl("http://sns.eu-west-1.amazonaws.com/x")).toBe(false);
    expect(isSnsUrl("https://sns.eu-west-1.amazonaws.com.evil.example/x")).toBe(
      false,
    );
    expect(isSnsUrl(undefined)).toBe(false);
  });
});
