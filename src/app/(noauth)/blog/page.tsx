import type { Metadata } from "next";
import Link from "next/link";
import { RiRssLine } from "react-icons/ri";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { BLOG_PAGE_SIZE } from "~/server/blog";
import { cachedPosts } from "~/server/catalog-cache";
import "~/styles/launches.css";
import "~/styles/product-page.css";
import "~/styles/blog.css";

export const revalidate = 3600;

type Props = { searchParams: Promise<{ page?: string }> };

const pageOf = (raw?: string) =>
  Math.max(1, Math.min(500, Number.parseInt(raw ?? "1", 10) || 1));

export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const page = pageOf((await searchParams).page);
  return {
    title: page > 1 ? `Blog, page ${page}` : "Blog: launch stories and guides",
    description:
      "Stories about the products launching on GetLaunched, and practical guides to launching a SaaS: directories, SEO and getting your first users.",
    alternates: {
      canonical: page > 1 ? `/blog?page=${page}` : "/blog",
      types: { "application/rss+xml": "/blog/rss.xml" },
    },
  };
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export default async function BlogIndex({ searchParams }: Props) {
  const page = pageOf((await searchParams).page);
  const { posts, total } = await cachedPosts(page);
  const last = Math.max(1, Math.ceil(total / BLOG_PAGE_SIZE));

  return (
    <LaunchShell className="product-page">
      <article className="product list-page blog-index">
        <header className="list-head">
          <h1>Blog</h1>
          <p>
            Launch stories from the makers on GetLaunched, and guides to getting
            your SaaS found.{" "}
            <a href="/blog/rss.xml" className="blog-rss">
              <RiRssLine aria-hidden="true" /> RSS
            </a>
          </p>
        </header>
        {posts.length ? (
          <ul className="blog-cards">
            {posts.map((post) => (
              <li key={post.id}>
                <Link href={`/blog/${post.slug}`}>
                  {post.coverImage ? (
                    // Covers are admin-set external URLs.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={post.coverImage} alt="" loading="lazy" />
                  ) : post.product ? (
                    <span className="blog-card-logo">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/products/${post.product.id}/logo`}
                        alt=""
                        width={56}
                        height={56}
                        loading="lazy"
                      />
                    </span>
                  ) : null}
                  <div>
                    <small>
                      {post.product ? "Launch story · " : ""}
                      {post.publishedAt
                        ? dateFormat.format(post.publishedAt)
                        : ""}{" "}
                      · {post.minutes} min read
                    </small>
                    <strong>{post.title}</strong>
                    <span>{post.description}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="launch-list-empty">No posts yet. Check back soon.</p>
        )}
        {last > 1 ? (
          <nav className="blog-pages" aria-label="Pages">
            {page > 1 ? (
              <Link href={page === 2 ? "/blog" : `/blog?page=${page - 1}`}>
                ← Newer
              </Link>
            ) : (
              <span />
            )}
            <span>
              Page {page} of {last}
            </span>
            {page < last ? (
              <Link href={`/blog?page=${page + 1}`}>Older →</Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </article>
    </LaunchShell>
  );
}
