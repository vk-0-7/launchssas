import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  RiArrowRightUpLine,
  RiCalendarLine,
  RiEditLine,
  RiExternalLinkLine,
  RiPriceTag3Line,
  RiVerifiedBadgeFill,
} from "react-icons/ri";
import { BadgeEmbed } from "~/components/catalog/BadgeEmbed";
import { LaunchFooter } from "~/components/catalog/LaunchFooter";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { ViewTracker, VisitLink } from "~/components/catalog/LaunchTracking";
import { MakerStats } from "~/components/catalog/MakerStats";
import { ProductComments } from "~/components/catalog/ProductComments";
import { ReportLaunchButton } from "~/components/catalog/ReportDialog";
import { ShareButton } from "~/components/catalog/ShareButton";
import { UpvoteButton } from "~/components/catalog/UpvoteButton";
import { absoluteUrl } from "~/config/site";
import { auth } from "~/lib/auth";
import { displayName } from "~/lib/display-name";
import { categoryFor } from "~/config/categories";
import { detailsSchema } from "~/lib/launch";
import { launchWeek, weekLabel } from "~/lib/launch-week";
import { db } from "~/server/db";
import { launchStats } from "~/server/stats";
import "~/styles/launches.css";
import "~/styles/product-page.css";

export const dynamic = "force-dynamic";

const loadProduct = cache(async (id: string) => {
  if (!/^[a-z0-9]{1,40}$/i.test(id)) return null;
  return db.productLaunch.findUnique({ where: { id } });
});

const dateFormat = new Intl.DateTimeFormat("en", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const product = await loadProduct((await params).id);
  if (!product?.published) return { robots: { index: false, follow: false } };
  const title = `${product.name}: ${product.tagline}`;
  const description =
    detailsSchema.parse(product.details).description.slice(0, 200) ||
    product.tagline;
  const url = "/products/" + product.id;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const product = await loadProduct((await params).id);
  const session = await auth.api.getSession({ headers: await headers() });
  const viewerId = session?.user?.id;
  const isMaker = !!product && product.userId === viewerId;
  // Only the maker can see a launch before it's public.
  if (!product || (!product.published && !isMaker)) notFound();

  const [listing, maker, comments, vote] = await Promise.all([
    db.catalogListing.findUnique({
      where: { slug: product.id },
      select: { score: true, launchedAt: true },
    }),
    db.user.findUnique({
      where: { id: product.userId },
      select: { name: true },
    }),
    db.productComment.findMany({
      where: { productId: product.id },
      orderBy: { createdAt: "asc" },
      take: 500,
      select: {
        id: true,
        body: true,
        createdAt: true,
        parentId: true,
        user: { select: { id: true, name: true, image: true } },
      },
    }),
    viewerId
      ? db.productVote.findUnique({
          where: {
            productId_userId: { productId: product.id, userId: viewerId },
          },
          select: { userId: true },
        })
      : null,
  ]);
  const stats =
    isMaker && product.published ? await launchStats(product.id) : null;
  const details = detailsSchema.parse(product.details);
  const launchedAt = listing?.launchedAt ?? null;
  const facts = [
    ["Category", details.category],
    ["Pricing", details.pricing],
    ["Built for", details.audience],
    ["Tech stack", details.tech],
  ].filter(([, value]) => value);

  return (
    <LaunchShell className="product-page">
      {product.published && !isMaker && <ViewTracker productId={product.id} />}
      {!product.published && (
        <p className="product-pending" role="status">
          Only you can see this page.{" "}
          {product.issue === "refunded"
            ? "This launch won’t go live, and your payment was refunded."
            : product.issue === "removed_by_admin"
              ? "This launch was taken down by the ListMySaaS team. Contact us if you think this is a mistake."
              : product.issue === "duplicate_after_payment"
                ? "This website was listed before your payment cleared, so this launch won’t go live. We’ll refund you."
                : "It goes public once your payment is confirmed."}
        </p>
      )}
      <article className="product">
        <div className="product-hero">
          <Image
            className="product-logo"
            unoptimized
            src={product.logo}
            width={80}
            height={80}
            alt={product.name + " logo"}
            priority
          />
          <div className="product-title">
            <h1>
              {product.name}
              {product.plan !== "Free" && (
                <RiVerifiedBadgeFill aria-label="Featured launch" />
              )}
            </h1>
            <p>{product.tagline}</p>
            <div className="product-meta">
              {details.category && (
                <Link
                  href={`/categories/${categoryFor(details.category).slug}`}
                >
                  <RiPriceTag3Line aria-hidden="true" />
                  {details.category}
                </Link>
              )}
              {launchedAt && (
                <span>
                  <RiCalendarLine aria-hidden="true" />
                  Launched {dateFormat.format(launchedAt)} ·{" "}
                  <Link
                    href={
                      "/?week=" +
                      new Date(launchWeek(launchedAt))
                        .toISOString()
                        .slice(0, 10)
                    }
                  >
                    {weekLabel(launchWeek(launchedAt))}
                  </Link>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="product-actions">
          <VisitLink
            className="product-visit"
            productId={product.id}
            count={product.published && !isMaker}
            href={product.website}
            rel={product.plan === "Free" ? "nofollow noopener" : "noopener"}
            target="_blank"
          >
            Visit website <RiArrowRightUpLine aria-hidden="true" />
          </VisitLink>
          {product.published ? (
            <UpvoteButton
              className="upvote product-upvote"
              productId={product.id}
              name={product.name}
              score={listing?.score ?? 0}
              voted={!!vote}
              label="Upvote"
            />
          ) : null}
          <ShareButton title={product.name} text={product.tagline} />
          {isMaker && product.issue !== "refunded" && (
            <Link
              className="product-edit"
              href={`/dashboard/product/${product.id}/edit`}
            >
              <RiEditLine aria-hidden="true" /> Edit
            </Link>
          )}
        </div>

        {product.gallery.length > 0 && (
          <div
            className="product-gallery"
            tabIndex={0}
            aria-label="Screenshots"
          >
            {product.gallery.map((src, i) => (
              <Image
                key={i}
                unoptimized
                src={src}
                width={700}
                height={440}
                alt={`${product.name} screenshot ${i + 1}`}
              />
            ))}
          </div>
        )}

        <section className="product-about" aria-labelledby="about-title">
          <h2 id="about-title">About {product.name}</h2>
          {details.description ? (
            <p className="product-description">{details.description}</p>
          ) : (
            <p className="product-description">{product.tagline}</p>
          )}
          {facts.length > 0 && (
            <dl>
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {(details.video || details.social) && (
            <p className="product-links">
              {details.video && (
                <a rel="nofollow noopener" target="_blank" href={details.video}>
                  Watch the demo <RiExternalLinkLine aria-hidden="true" />
                </a>
              )}
              {details.social && (
                <a
                  rel="nofollow noopener"
                  target="_blank"
                  href={details.social}
                >
                  Follow the maker <RiExternalLinkLine aria-hidden="true" />
                </a>
              )}
            </p>
          )}
          <p className="product-maker">
            <span aria-hidden="true">
              {(maker?.name?.trim()[0] ?? "M").toUpperCase()}
            </span>
            Launched by{" "}
            {product.published ? (
              <Link href={`/makers/${product.userId}`}>
                {displayName(maker?.name, "the maker")}
              </Link>
            ) : (
              <strong>{displayName(maker?.name, "the maker")}</strong>
            )}
          </p>
          {product.published && !isMaker && (
            <ReportLaunchButton productId={product.id} signedIn={!!viewerId} />
          )}
        </section>

        {stats && <MakerStats stats={stats} upvotes={listing?.score ?? 0} />}
        {isMaker && product.published && (
          <BadgeEmbed
            name={product.name}
            productUrl={absoluteUrl("/products/" + product.id)}
            badgeUrl={absoluteUrl(`/api/products/${product.id}/badge`)}
          />
        )}

        <ProductComments
          productId={product.id}
          makerId={product.userId}
          open={product.published}
          initial={comments.map((comment) => ({
            id: comment.id,
            body: comment.body,
            createdAt: comment.createdAt.toISOString(),
            parentId: comment.parentId,
            author: comment.user,
          }))}
        />
      </article>
      <LaunchFooter />
    </LaunchShell>
  );
}
