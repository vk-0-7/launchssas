import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";

const delivery = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("~/server/email", () => ({ sendSignInEmail: delivery.send }));

it.skipIf(process.env.RUN_AUTH_DATABASE_TESTS !== "1")(
  "creates an account and session from a single-use magic link using the configured database",
  async () => {
    const { auth } = await import("./auth");
    const { db } = await import("~/server/db");
    const origin = process.env.NEXT_PUBLIC_APP_URL!;
    const email = `auth-test-${randomUUID()}@example.invalid`;
    let verificationId: string | undefined;

    try {
      const response = await auth.handler(
        new Request(`${origin}/api/auth/sign-in/magic-link`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: origin },
          body: JSON.stringify({
            email,
            callbackURL: "/dashboard/product/new",
          }),
        }),
      );
      expect(response.status).toBe(200);
      expect(delivery.send).toHaveBeenCalledOnce();
      const message = delivery.send.mock.calls[0]![0] as {
        email: string;
        url: string;
      };
      expect(message.email).toBe(email);
      const link = new URL(message.url);
      expect(link.origin).toBe(origin);
      const verification = await db.verification.findFirstOrThrow({
        where: { value: { contains: email } },
      });
      verificationId = verification.id;
      expect(verification.identifier).not.toBe(link.searchParams.get("token"));
      expect(verification.expiresAt.getTime() - Date.now()).toBeGreaterThan(
        8 * 60 * 1000,
      );

      const verified = await auth.handler(new Request(message.url));
      expect(verified.status).toBe(302);
      expect(verified.headers.get("location")).toBe(
        `${origin}/dashboard/product/new`,
      );
      const cookies = verified.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      const session = await auth.api.getSession({
        headers: new Headers({ cookie: cookies }),
      });
      expect(session?.user.email).toBe(email);
      expect(session?.user.emailVerified).toBe(true);

      const replay = await auth.handler(new Request(message.url));
      expect(replay.status).toBe(302);
      expect(replay.headers.get("location")).toContain("error=INVALID_TOKEN");
    } finally {
      if (verificationId)
        await db.verification.deleteMany({ where: { id: verificationId } });
      await db.user.deleteMany({ where: { email } });
      await db.$disconnect();
    }
  },
  30_000,
);
