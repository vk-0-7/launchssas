import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Nav } from "~/components/site/Nav";
import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { db } from "~/server/db";
import { ConfirmSubmit } from "../../ConfirmSubmit";
import { deletePostAction } from "../actions";
import { PostEditor } from "../PostEditor";
import "~/styles/admin.css";

export const metadata: Metadata = {
  title: "Edit post",
  robots: { index: false, follow: false },
};

export default async function EditPost({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user)
    redirect(`/sign-in?returnTo=${encodeURIComponent(`/admin/blog/${id}`)}`);
  if (!isAdmin(user)) notFound();
  const post = await db.blogPost.findUnique({ where: { id } });
  if (!post) notFound();
  const { notice, ok } = await searchParams;

  return (
    <main className="lms-page min-h-screen">
      <Nav />
      <div className="admin">
        <p className="admin-sub">
          <Link href="/admin/blog">← Blog</Link>
        </p>
        <h1>{post.title}</h1>
        <p className="admin-sub">
          {post.publishedAt ? "Published" : "Draft"} ·{" "}
          <Link
            href={`/blog/${post.slug}${post.publishedAt ? "" : "?preview=1"}`}
          >
            {post.publishedAt ? "View" : "Preview"} /blog/{post.slug}
          </Link>
        </p>
        {notice ? (
          <p
            className={"admin-notice" + (ok === "1" ? "" : " error")}
            role="status"
          >
            {notice}
          </p>
        ) : null}
        <PostEditor
          post={{
            id: post.id,
            title: post.title,
            slug: post.slug,
            description: post.description,
            body: post.body,
            coverImage: post.coverImage ?? "",
            productId: post.productId ?? "",
            published: !!post.publishedAt,
          }}
        />
        <form action={deletePostAction} className="admin-editor-delete">
          <input type="hidden" name="id" value={post.id} />
          <ConfirmSubmit tone="danger" confirm="Delete this post for good?">
            Delete post
          </ConfirmSubmit>
        </form>
      </div>
    </main>
  );
}
