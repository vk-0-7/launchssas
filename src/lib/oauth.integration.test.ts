import sharp from "sharp";
import { launchWeek, WEEK_MS } from "./launch-week";
import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";

it.skipIf(process.env.RUN_AUTH_DATABASE_TESTS !== "1")(
  "completes new and returning Google callbacks against the database with a mocked provider",
  async () => {
    const { auth } = await import("./auth");
    const { db } = await import("~/server/db");
    const context = await auth.$context;
    const provider = context.socialProviders.find(
      (item) => item.id === "google",
    );
    expect(provider).toBeDefined();
    const origin = process.env.NEXT_PUBLIC_APP_URL!;
    const id = randomUUID();
    const email = `google-test-${id}@example.invalid`;
    const user = { email, emailVerified: true, name: "Google Test" };
    const validation = vi
      .spyOn(provider!, "validateAuthorizationCode")
      .mockResolvedValue({
        accessToken: "mock-google-access-token",
        refreshToken: "mock-google-refresh-token",
        accessTokenExpiresAt: new Date(Date.now() + 3600000),
      });
    const profile = vi.spyOn(provider!, "getUserInfo").mockResolvedValue({
      user,
      data: { sub: id, email, email_verified: true, name: user.name },
    });

    try {
      let firstUserId: string | undefined;
      for (let attempt = 0; attempt < 2; attempt++) {
        const started = await auth.handler(
          new Request(`${origin}/api/auth/sign-in/social`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: origin },
            body: JSON.stringify({
              provider: "google",
              callbackURL: "/dashboard/product/new",
              newUserCallbackURL: "/dashboard/product/new",
              disableRedirect: true,
            }),
          }),
        );
        expect(started.status).toBe(200);
        const body = (await started.json()) as { url: string };
        const cookies = started.headers
          .getSetCookie()
          .map((value) => value.split(";")[0])
          .join("; ");
        const callback = new URL(`${origin}/api/auth/callback/google`);
        callback.searchParams.set(
          "state",
          new URL(body.url).searchParams.get("state")!,
        );
        callback.searchParams.set("code", "mock-google-code");
        callback.searchParams.set("iss", "https://accounts.google.com");

        const completed = await auth.handler(
          new Request(callback, { headers: { Cookie: cookies } }),
        );
        expect(completed.status).toBe(302);
        expect(new URL(completed.headers.get("location")!, origin).href).toBe(
          `${origin}/dashboard/product/new`,
        );
        const sessionCookies = completed.headers
          .getSetCookie()
          .map((value) => value.split(";")[0])
          .join("; ");
        const session = await auth.api.getSession({
          headers: new Headers({ Cookie: sessionCookies }),
        });
        expect(session?.user.email).toBe(email);
        if (process.env.RUN_AUTH_HTTP_TESTS === "1" && attempt === 0) {
          const login = await fetch(
            `${origin}/sign-in?returnTo=%2Fdashboard%2Fproduct%2Fnew`,
            {
              headers: { Cookie: sessionCookies },
              redirect: "manual",
            },
          );
          expect(login.status).toBe(307);
          expect(new URL(login.headers.get("location")!, origin).pathname).toBe(
            "/dashboard/product/new",
          );
          const form = await fetch(`${origin}/dashboard/product/new`, {
            headers: { Cookie: sessionCookies },
            redirect: "manual",
          });
          expect(form.status).toBe(200);
          expect(await form.text()).toContain("Launch a product");
          if (process.env.RUN_AD_HTTP_TESTS === "1") {
            for (const path of [
              "/dashboard/ads/new?slot=right",
              "/dashboard/ads",
            ]) {
              const page = await fetch(origin + path, {
                headers: { Cookie: sessionCookies },
                redirect: "manual",
              });
              expect(page.status).toBe(200);
              expect(await page.text()).toContain("$4.99");
            }
            const ad = {
              website: "https://example.com/",
              name: "Test ad",
              tagline: "A test product ad",
              slot: "right",
            };
            const headers = {
              "Content-Type": "application/json",
              Cookie: sessionCookies,
            };
            const invalid = await fetch(origin + "/api/ads/checkout", {
              method: "POST",
              headers,
              body: JSON.stringify({ ...ad, renewalConsent: false }),
            });
            expect(invalid.status).toBe(400);
            // Check the missing-configuration path without creating a live checkout.
            if (
              !process.env.DODO_PAYMENTS_API_KEY ||
              !process.env.DODO_AD_WEEKLY_PRODUCT_ID
            ) {
              const checkout = await fetch(origin + "/api/ads/checkout", {
                method: "POST",
                headers,
                body: JSON.stringify({ ...ad, renewalConsent: true }),
              });
              expect(checkout.status).toBe(503);
              expect(
                await db.adBooking.count({
                  where: { userId: session!.user.id },
                }),
              ).toBe(0);
            }
          }
          if (process.env.MEDIA_UI_SCRIPT) {
            const { execFile } = await import("node:child_process");
            await new Promise<void>((resolve, reject) => {
              execFile(
                process.execPath,
                [process.env.MEDIA_UI_SCRIPT!],
                {
                  env: { ...process.env, UI_SESSION_COOKIE: sessionCookies },
                  timeout: 90000,
                },
                (error, stdout, stderr) => {
                  if (error)
                    reject(new Error("Media browser check failed: " + stderr));
                  else {
                    console.log(stdout.trim());
                    resolve();
                  }
                },
              );
            });
          }
          if (process.env.RUN_PRODUCT_AI_LIVE_TESTS === "1") {
            const filled = await fetch(origin + "/api/launch/ai", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Cookie: sessionCookies,
              },
              body: JSON.stringify({
                mode: "Fill",
                website: "https://oneclicklaunch.dev/",
              }),
            });
            expect(filled.status).toBe(200);
            const result = (await filled.json()) as {
              name: string;
              tagline: string;
              description: string;
              category: string;
            };
            expect(result.name.toLowerCase().replace(/[^a-z]/g, "")).toContain(
              "oneclicklaunch",
            );
            expect(result.tagline.length).toBeGreaterThan(0);
            expect(result.tagline.length).toBeLessThanOrEqual(80);
            expect(result.description.length).toBeGreaterThan(20);
            expect(result.category.length).toBeGreaterThan(0);
          }
          if (process.env.RUN_PRODUCT_HTTP_TESTS === "1") {
            const name = "Publication Test " + id;
            const logo =
              "data:image/webp;base64," +
              (await sharp("public/favicon.png").webp().toBuffer()).toString(
                "base64",
              );
            const submitted = await fetch(origin + "/api/launch", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Cookie: sessionCookies,
              },
              body: JSON.stringify({
                name,
                tagline: "A complete test product",
                website: "https://" + id + ".example",
                logo,
                gallery: [logo],
                details: {
                  description: "Full product description " + id,
                  category: "Productivity",
                  pricing: "Free",
                  audience: "Founders",
                  tech: "Next.js",
                  video: "https://www.youtube.com/watch?v=test",
                },
                plan: "Free",
                homepageAd: false,
              }),
            });
            expect(submitted.status).toBe(200);
            const result = (await submitted.json()) as { url: string };
            const record = await db.catalogListing.findUniqueOrThrow({
              where: { slug: result.url.split("/").pop()! },
            });
            expect(record.launchedAt).not.toBeNull();
            expect(launchWeek(record.launchedAt!)).toBe(launchWeek());
            const homepage = await (
              await fetch(origin + "/?q=" + encodeURIComponent(name))
            ).text();
            expect(/<ol>([\s\S]*?)<\/ol>/.exec(homepage)?.[1]).toContain(name);
            const lastWeek = new Date(launchWeek() - WEEK_MS)
              .toISOString()
              .slice(0, 10);
            const archive = await (
              await fetch(
                origin +
                  "/?week=" +
                  lastWeek +
                  "&q=" +
                  encodeURIComponent(name),
              )
            ).text();
            expect(
              /<ol>([\s\S]*?)<\/ol>/.exec(archive)?.[1] ?? "",
            ).not.toContain(name);
            const page = await fetch(origin + result.url);
            expect(page.status).toBe(200);
            expect(await page.text()).toContain(
              "Full product description " + id,
            );
          }
        }
        if (attempt === 0) firstUserId = session?.user.id;
        else expect(session?.user.id).toBe(firstUserId);
        expect(
          await db.account.count({
            where: { providerId: "google", accountId: id },
          }),
        ).toBe(1);
      }
      const errorPage = await auth.handler(
        new Request(`${origin}/api/auth/error?error=internal_server_error`),
      );
      expect(errorPage.status).toBe(302);
      expect(new URL(errorPage.headers.get("location")!).pathname).toBe(
        "/sign-in",
      );
    } finally {
      validation.mockRestore();
      profile.mockRestore();
      await db.catalogListing.deleteMany({
        where: { website: "https://" + id + ".example/" },
      });
      await db.productLaunch.deleteMany({
        where: { website: "https://" + id + ".example/" },
      });
      await db.user.deleteMany({ where: { email } });
      await db.$disconnect();
    }
  },
  120_000,
);
