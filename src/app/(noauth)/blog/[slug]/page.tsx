import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RiArrowRightLine, RiExternalLinkLine } from "react-icons/ri";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { absoluteUrl, siteConfig } from "~/config/site";
import { auth } from "~/lib/auth";
import { headings, Markdown, readingMinutes } from "~/lib/markdown";
import { isAdmin } from "~/server/admin";
import { postBySlug } from "~/server/blog";
import { cachedMorePosts, cachedPost } from "~/server/catalog-cache";
import "~/styles/launches.css";
import "~/styles/product-page.css";
import "~/styles/blog.css";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
};

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** Drafts are visible to admins who open ?preview=1. */
async function load({ params, searchParams }: Props) {
  const { slug } = await params;
  const wantsPreview = (await searchParams).preview === "1";
  const preview =
    wantsPreview &&
    isAdmin((await auth.api.getSession({ headers: await headers() }))?.user);
  return preview ? postBySlug(slug, true) : cachedPost(slug);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const post = await load(props);
  if (!post) return { robots: { index: false, follow: false } };
  const url = `/blog/${post.slug}`;
  const image =
    post.coverImage ??
    (post.product ? `/products/${post.product.id}/opengraph-image` : undefined);
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: url },
    robots: post.publishedAt ? undefined : { index: false, follow: false },
    openGraph: {
      type: "article",
      url,
      title: post.title,
      description: post.description,
      publishedTime: post.publishedAt?.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function BlogPost(props: Props) {
  const post = await load(props);
  if (!post) notFound();
  const toc = headings(post.body);
  const more = await cachedMorePosts(post.id);
  const structured = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.publishedAt?.toISOString(),
    dateModified: post.updatedAt.toISOString(),
    mainEntityOfPage: absoluteUrl(`/blog/${post.slug}`),
    ...(post.coverImage ? { image: post.coverImage } : {}),
    author: { "@type": "Organization", name: siteConfig.name },
    publisher: {
      "@type": "Organization",
      name: siteConfig.name,
      logo: { "@type": "ImageObject", url: absoluteUrl("/logo.png") },
    },
    ...(post.product
      ? {
          about: {
            "@type": "SoftwareApplication",
            name: post.product.name,
            url: post.product.website,
          },
        }
      : {}),
  };

  return (
    <LaunchShell className="product-page">
      <article className="product list-page blog-post">
        {!post.publishedAt ? (
          <p className="blog-draft" role="status">
            Draft preview. Only admins can see this page.
          </p>
        ) : null}
        <nav className="list-crumbs" aria-label="Breadcrumb">
          <Link href="/blog">Blog</Link>
          {post.product ? " / Launch stories" : ""}
        </nav>
        <header className="blog-head">
          <h1>{post.title}</h1>
          <p>
            {post.publishedAt ? (
              <time dateTime={post.publishedAt.toISOString()}>
                {dateFormat.format(post.publishedAt)}
              </time>
            ) : (
              "Not published"
            )}{" "}
            · {readingMinutes(post.body)} min read
          </p>
        </header>
        {post.coverImage ? (
          // Admin-set external URL.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="blog-cover" src={post.coverImage} alt="" />
        ) : null}

        {post.product ? (
          <aside className="blog-product" aria-label={post.product.name}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/products/${post.product.id}/logo`}
              alt=""
              width={52}
              height={52}
            />
            <div>
              <strong>{post.product.name}</strong>
              <span>{post.product.tagline}</span>
            </div>
            <div className="blog-product-links">
              <a href={post.product.website} target="_blank" rel="noopener">
                Visit website <RiExternalLinkLine aria-hidden="true" />
              </a>
              <Link href={`/products/${post.product.id}`}>
                Upvote on GetLaunched
              </Link>
            </div>
          </aside>
        ) : null}

        {toc.length >= 3 ? (
          <nav className="blog-toc" aria-label="In this article">
            <strong>In this article</strong>
            <ol>
              {toc.map((item) => (
                <li key={item.id}>
                  <a href={`#${item.id}`}>{item.text}</a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        <div className="blog-body">
          <Markdown source={post.body} />
        </div>

        <aside className="blog-cta">
          <div>
            <strong>Launching a SaaS?</strong>
            <p>
              Launch it on GetLaunched for free and get in front of founders and
              early adopters this week.
            </p>
          </div>
          <Link href="/dashboard/product/new">
            Launch your product <RiArrowRightLine aria-hidden="true" />
          </Link>
        </aside>

        {more.length ? (
          <nav className="blog-more" aria-label="Keep reading">
            <h2>Keep reading</h2>
            <ul>
              {more.map((item) => (
                <li key={item.slug}>
                  <Link href={`/blog/${item.slug}`}>
                    <strong>{item.title}</strong>
                    <span>{item.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </article>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structured).replace(/</g, "\\u003c"),
        }}
      />
    </LaunchShell>
  );
}
