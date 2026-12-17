import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Nav } from "~/components/site/Nav";
import { launchPlanName } from "~/config/pricing";
import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { adminPosts, launchesWithoutArticle } from "~/server/blog";
import { ConfirmSubmit } from "../ConfirmSubmit";
import { draftArticleAction } from "./actions";
import "~/styles/admin.css";

export const metadata: Metadata = {
  title: "Blog admin",
  robots: { index: false, follow: false },
};

const date = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export default async function BlogAdmin({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user) redirect("/sign-in?returnTo=%2Fadmin%2Fblog");
  if (!isAdmin(user)) notFound();
  const { notice, ok } = await searchParams;
  const [posts, queue] = await Promise.all([
    adminPosts(),
    launchesWithoutArticle(),
  ]);
  const aiReady = !!process.env.OPENAI_API_KEY;

  return (
    <main className="lms-page min-h-screen">
      <Nav />
      <div className="admin">
        <p className="admin-sub">
          <Link href="/admin">← Admin</Link>
        </p>
        <h1>Blog</h1>
        {notice ? (
          <p
            className={"admin-notice" + (ok === "1" ? "" : " error")}
            role="status"
          >
            {notice}
          </p>
        ) : null}
        <p className="admin-toolbar">
          <Link href="/admin/blog/new" className="admin-button primary">
            New post
          </Link>
          <Link href="/blog" className="admin-button">
            View blog
          </Link>
        </p>

        <h2 className="admin-h2">Posts</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Status</th>
                <th>Launch</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {posts.length ? (
                posts.map((post) => (
                  <tr key={post.id}>
                    <td>
                      <Link href={`/admin/blog/${post.id}`}>{post.title}</Link>
                      <div className="admin-muted">/blog/{post.slug}</div>
                    </td>
                    <td>
                      {post.publishedAt ? (
                        <span className="admin-badge green">
                          Published {date.format(post.publishedAt)}
                        </span>
                      ) : (
                        <span className="admin-badge orange">Draft</span>
                      )}
                    </td>
                    <td>
                      {post.product ? (
                        <Link href={`/products/${post.product.id}`}>
                          {post.product.name}
                        </Link>
                      ) : (
                        <span className="admin-muted">—</span>
                      )}
                    </td>
                    <td>{date.format(post.updatedAt)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="admin-empty">
                    No posts yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <h2 className="admin-h2">Paid launches without an article</h2>
        <p className="admin-sub">
          {aiReady
            ? "Write a first draft from the maker’s listing and website. It is saved unpublished for you to check."
            : "Set OPENAI_API_KEY to draft these with AI, or write them by hand with the launch’s product ID."}
        </p>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Launch</th>
                <th>Plan</th>
                <th>Created</th>
                <th>
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {queue.length ? (
                queue.map((launch) => (
                  <tr key={launch.id}>
                    <td>
                      <Link href={`/products/${launch.id}`}>{launch.name}</Link>
                      <div className="admin-muted">
                        {launch.tagline} · ID {launch.id}
                      </div>
                    </td>
                    <td>{launchPlanName(launch.plan)}</td>
                    <td>{date.format(launch.createdAt)}</td>
                    <td>
                      {aiReady ? (
                        <form action={draftArticleAction}>
                          <input
                            type="hidden"
                            name="productId"
                            value={launch.id}
                          />
                          <ConfirmSubmit
                            confirm={`Write an AI draft about ${launch.name}? It takes about a minute.`}
                          >
                            Draft with AI
                          </ConfirmSubmit>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="admin-empty">
                    Every paid launch has an article.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
