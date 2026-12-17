import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Nav } from "~/components/site/Nav";
import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { PostEditor } from "../PostEditor";
import "~/styles/admin.css";

export const metadata: Metadata = {
  title: "New post",
  robots: { index: false, follow: false },
};

export default async function NewPost() {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user) redirect("/sign-in?returnTo=%2Fadmin%2Fblog%2Fnew");
  if (!isAdmin(user)) notFound();
  return (
    <main className="lms-page min-h-screen">
      <Nav />
      <div className="admin">
        <p className="admin-sub">
          <Link href="/admin/blog">← Blog</Link>
        </p>
        <h1>New post</h1>
        <PostEditor />
      </div>
    </main>
  );
}
