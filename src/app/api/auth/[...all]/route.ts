import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "~/lib/auth";
import { isEmailSignInConfigured } from "~/server/email";

const handlers = toNextJsHandler(auth);
export const GET = handlers.GET;
export async function POST(request: Request) {
  if (
    new URL(request.url).pathname === "/api/auth/sign-in/magic-link" &&
    !isEmailSignInConfigured()
  ) {
    return Response.json(
      {
        code: "EMAIL_SIGN_IN_UNAVAILABLE",
        message: "Email sign-in is temporarily unavailable.",
      },
      { status: 503 },
    );
  }
  return handlers.POST(request);
}
