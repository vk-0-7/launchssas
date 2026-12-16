import { env } from "~/env";
import { Suspense } from "react";
import { AuthForm } from "~/components/site/AuthForm";
import { isEmailSignInConfigured } from "~/server/email";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "~/lib/auth";
import { safeAuthReturnTo } from "~/lib/auth-return";
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const params = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user) redirect(safeAuthReturnTo(params.returnTo));
  return (
    <Suspense>
      <AuthForm
        googleEnabled={!!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)}
        emailEnabled={isEmailSignInConfigured()}
      />
    </Suspense>
  );
}
