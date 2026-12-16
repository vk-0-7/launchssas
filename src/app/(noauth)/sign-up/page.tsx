import { env } from "~/env";
import { Suspense } from "react";
import { AuthForm } from "~/components/site/AuthForm";
import { isEmailSignInConfigured } from "~/server/email";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sign up",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <Suspense>
      <AuthForm
        googleEnabled={!!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)}
        emailEnabled={isEmailSignInConfigured()}
      />
    </Suspense>
  );
}
