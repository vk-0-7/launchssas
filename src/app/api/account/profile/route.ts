import { auth } from "~/lib/auth";
import { makerProfileSchema } from "~/lib/maker-profile";
import { saveProfile } from "~/server/account";

/** Saves the signed-in person's public profile. */
export async function PUT(request: Request) {
  const user = (await auth.api.getSession({ headers: request.headers }))?.user;
  if (!user) return Response.json({ error: "Sign in." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Send JSON." }, { status: 415 });
  const input = makerProfileSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) {
    const field = input.error.issues[0]?.path[0];
    return Response.json(
      {
        error:
          field === "name"
            ? "Enter a name up to 60 characters."
            : field === "bio"
              ? "Keep your bio under 280 characters."
              : field === "photo"
                ? "Choose a different photo."
                : field === "website"
                  ? "Enter a valid website link."
                  : field === "x"
                    ? "Enter a valid x.com link."
                    : field === "github"
                      ? "Enter a valid github.com link."
                      : field === "linkedin"
                        ? "Enter a valid linkedin.com link."
                        : "Check your profile details.",
      },
      { status: 400 },
    );
  }
  return (await saveProfile(user.id, input.data))
    ? Response.json({ ok: true })
    : Response.json({ error: "Choose a different photo." }, { status: 400 });
}
