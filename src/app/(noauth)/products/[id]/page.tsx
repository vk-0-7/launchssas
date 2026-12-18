import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Fragment } from "react";
import {
  RiAppleFill,
  RiArrowRightLine,
  RiArrowRightUpLine,
  RiCalendarLine,
  RiGithubFill,
  RiGooglePlayFill,
  RiEditLine,
  RiExternalLinkLine,
  RiPriceTag3Line,
  RiRestartLine,
  RiStarFill,
  RiVerifiedBadgeFill,
} from "react-icons/ri";
import { BadgeEmbed } from "~/components/catalog/BadgeEmbed";
import { LaunchList } from "~/components/catalog/LaunchList";
import { DealEditor, DealOffer } from "~/components/catalog/ProductDeal";
import { ProductReviews } from "~/components/catalog/ProductReviews";
import { SaveButton } from "~/components/catalog/SaveButton";
import { CoMakerEditor } from "~/components/catalog/CoMakerEditor";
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
import { readDetails } from "~/lib/launch";
import { launchWeek, weekLabel } from "~/lib/launch-week";
import { db } from "~/server/db";
import { websiteRel } from "~/server/badge-check";
import { isAdmin } from "~/server/admin";
import { articleFor } from "~/server/blog";
import { relaunchLinks, relaunchStatus } from "~/server/relaunch";
import { coMakerInvites, coMakers } from "~/server/co-makers";
import { activeDeal } from "~/server/deals";
import { productReviews } from "~/server/reviews";
import { similarRows } from "~/server/listings";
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
    readDetails(product.details).description.slice(0, 200) || product.tagline;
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

  const details = readDetails(product.details);
  const category = details.category ? categoryFor(details.category) : null;
  const [
    listing,
    maker,
    comments,
    vote,
    similar,
    deal,
    ownDeal,
    reviews,
    saved,
    team,
    invites,
    article,
  ] = await Promise.all([
    db.catalogListing.findUnique({
      where: { slug: product.id },
      select: { score: true, launchedAt: true, kind: true },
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
    category && product.published
      ? similarRows(product.id, category.slug).catch(() => [])
      : [],
    product.published && !product.issue ? activeDeal(product.id) : null,
    // The maker edits their deal even after it ends.
    isMaker && !product.issue
      ? db.productDeal.findUnique({
          where: { productId: product.id },
          select: { title: true, code: true, url: true, endsAt: true },
        })
      : null,
    product.published ? productReviews(product.id).catch(() => null) : null,
    viewerId
      ? db.collectionItem.findFirst({
          where: {
            productId: product.id,
            collection: { userId: viewerId, isDefault: true },
          },
          select: { productId: true },
        })
      : null,
    coMakers(product.id),
    isMaker ? coMakerInvites(product.id) : [],
    product.published ? articleFor(product.id) : null,
  ]);
  // The owner and the co-makers who accepted.
  const makerIds = [product.userId, ...team.map((person) => person.id)];
  const onTeam = !!viewerId && makerIds.includes(viewerId);
  const asDeal = (d: typeof deal) =>
    d && { ...d, endsAt: d.endsAt?.toISOString() ?? null };
  const stats =
    isMaker && product.published ? await launchStats(product.id) : null;
  const [relaunched, relaunch] = await Promise.all([
    product.published
      ? relaunchLinks(product.id)
      : { previous: null, next: null },
    onTeam && product.published ? relaunchStatus(product.id, viewerId) : null,
  ]);
  const launchedAt = listing?.launchedAt ?? null;
  // Booked for a week that hasn't started: visible, but not on the board yet.
  const upcoming =
    !!launchedAt &&
    launchedAt.getTime() > Date.now() &&
    listing?.kind !== "hidden-product";
  const facts = [
    ["Pricing", [details.pricing, details.price].filter(Boolean).join(" · ")],
    ["Platforms", details.platforms.join(", ")],
    ["Built for", details.audience],
    ["Tech stack", details.tech],
  ].filter(([, value]) => value);
  const stores = [
    details.appStore && {
      href: details.appStore,
      label: "App Store",
      icon: <RiAppleFill aria-hidden="true" />,
    },
    details.playStore && {
      href: details.playStore,
      label: "Google Play",
      icon: <RiGooglePlayFill aria-hidden="true" />,
    },
    details.github && {
      href: details.github,
      label: "GitHub",
      icon: <RiGithubFill aria-hidden="true" />,
    },
  ].filter((store) => !!store);
  const pageUrl = absoluteUrl("/products/" + product.id);
  const structured = product.published
    ? [
        {
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: product.name,
          description: details.description || product.tagline,
          url: product.website,
          mainEntityOfPage: pageUrl,
          applicationCategory: category?.name ?? "BusinessApplication",
          operatingSystem: details.platforms.length
            ? details.platforms.join(", ")
            : undefined,
          ...(reviews?.count
            ? {
                aggregateRating: {
                  "@type": "AggregateRating",
                  ratingValue: reviews.average,
                  reviewCount: reviews.count,
                  bestRating: 5,
                  worstRating: 1,
                },
              }
            : {}),
          ...(details.pricing === "Free" || details.pricing === "Open source"
            ? { offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }
            : {}),
        },
        details.faq.length > 0 && {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: details.faq.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.answer },
          })),
        },
      ].filter(Boolean)
    : [];

  return (
    <LaunchShell className="product-page">
      {product.published && !isMaker && <ViewTracker productId={product.id} />}
      {relaunched.next && (
        <p className="product-pending product-relaunched" role="status">
          {product.name} relaunched
          {relaunched.next.launchedAt
            ? ` on ${dateFormat.format(relaunched.next.launchedAt)}`
            : ""}
          .{" "}
          <Link href={`/products/${relaunched.next.id}`}>
            See the new launch
          </Link>
        </p>
      )}
      {product.published && upcoming && (
        <p className="product-pending" role="status">
          Coming soon: {product.name} goes live on the launch board on{" "}
          {dateFormat.format(launchedAt)} ({weekLabel(launchWeek(launchedAt))}).
          Upvotes open then. <Link href="/upcoming">See upcoming launches</Link>
        </p>
      )}
      {!product.published && (
        <p className="product-pending" role="status">
          Only you can see this page.{" "}
          {product.issue === "refunded"
            ? "This launch won’t go live, and your payment was refunded."
            : product.issue === "removed_by_admin"
              ? "This launch was taken down by the GetLaunched team. Contact us if you think this is a mistake."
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
              {category && (
                <Link href={`/categories/${category.slug}`}>
                  <RiPriceTag3Line aria-hidden="true" />
                  {details.category}
                </Link>
              )}
              {reviews && reviews.count > 0 && (
                <a href="#reviews">
                  <RiStarFill aria-hidden="true" />
                  {reviews.average.toFixed(1)} ({reviews.count})
                </a>
              )}
              {launchedAt && (
                <span>
                  <RiCalendarLine aria-hidden="true" />
                  {upcoming ? "Launches" : "Launched"}{" "}
                  {dateFormat.format(launchedAt)} ·{" "}
                  <Link
                    href={
                      upcoming
                        ? "/upcoming"
                        : "/?week=" +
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
            rel={websiteRel(product)}
            target="_blank"
          >
            Visit website <RiArrowRightUpLine aria-hidden="true" />
          </VisitLink>
          {product.published && !upcoming ? (
            <UpvoteButton
              className="upvote product-upvote"
              productId={product.id}
              name={product.name}
              score={listing?.score ?? 0}
              voted={!!vote}
              label="Upvote"
            />
          ) : null}
          {product.published && (
            <SaveButton
              productId={product.id}
              signedIn={!!viewerId}
              saved={!!saved}
            />
          )}
          <ShareButton title={product.name} text={product.tagline} />
          {isMaker && product.issue !== "refunded" && (
            <Link
              className="product-edit"
              href={`/dashboard/product/${product.id}/edit`}
            >
              <RiEditLine aria-hidden="true" /> Edit
            </Link>
          )}
          {relaunch?.ok && (
            <Link
              className="product-edit"
              href={`/dashboard/product/${product.id}/relaunch`}
            >
              <RiRestartLine aria-hidden="true" /> Relaunch
            </Link>
          )}
        </div>

        {deal && (
          <DealOffer deal={asDeal(deal)!} fallbackUrl={product.website} />
        )}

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

        {product.whatsNew && (
          <section className="product-whatsnew" aria-labelledby="new-title">
            <h2 id="new-title">What’s new in this relaunch</h2>
            <p>{product.whatsNew}</p>
            {relaunched.previous && (
              <Link href={`/products/${relaunched.previous.id}`}>
                Previous launch
                {relaunched.previous.launchedAt
                  ? `, ${dateFormat.format(relaunched.previous.launchedAt)}`
                  : ""}{" "}
                <RiArrowRightLine aria-hidden="true" />
              </Link>
            )}
          </section>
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
          {stores.length > 0 && (
            <p className="product-stores">
              {stores.map((store) => (
                <a
                  key={store.label}
                  rel="nofollow noopener"
                  target="_blank"
                  href={store.href}
                >
                  {store.icon}
                  {store.label}
                </a>
              ))}
            </p>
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
            <span>
              Launched by{" "}
              {product.published ? (
                <Link href={`/makers/${product.userId}`}>
                  {displayName(maker?.name, "the maker")}
                </Link>
              ) : (
                <strong>{displayName(maker?.name, "the maker")}</strong>
              )}
              {team.map((person, i) => (
                <Fragment key={person.id}>
                  {i === team.length - 1 ? " and " : ", "}
                  {product.published ? (
                    <Link href={`/makers/${person.id}`}>
                      {displayName(person.name, "a co-maker")}
                    </Link>
                  ) : (
                    <strong>{displayName(person.name, "a co-maker")}</strong>
                  )}
                </Fragment>
              ))}
            </span>
          </p>
          {product.published && !isMaker && (
            <ReportLaunchButton productId={product.id} signedIn={!!viewerId} />
          )}
        </section>

        {article && (
          <Link href={`/blog/${article.slug}`} className="product-story">
            <small>Launch story</small>
            <strong>{article.title}</strong>
            <span>
              Read the article <RiArrowRightLine aria-hidden="true" />
            </span>
          </Link>
        )}

        {details.faq.length > 0 && (
          <section className="product-faq" aria-labelledby="faq-title">
            <h2 id="faq-title">Questions about {product.name}</h2>
            {details.faq.map((item, i) => (
              <details key={i} open={i === 0}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </section>
        )}

        {stats && <MakerStats stats={stats} upvotes={listing?.score ?? 0} />}
        {isMaker && !product.issue && (
          <DealEditor productId={product.id} deal={asDeal(ownDeal)} />
        )}
        {isMaker && product.published && (
          <BadgeEmbed
            productId={product.id}
            free={product.plan === "Free"}
            verified={!!product.badgeVerifiedAt}
            name={product.name}
            productUrl={absoluteUrl("/products/" + product.id)}
            badgeUrl={absoluteUrl(`/api/products/${product.id}/badge`)}
          />
        )}

        {isMaker && !product.issue && (
          <CoMakerEditor
            productId={product.id}
            initial={invites.map((invite) => ({
              id: invite.id,
              email: invite.email,
              name: invite.user?.name ?? null,
              accepted: !!invite.acceptedAt,
            }))}
          />
        )}

        {reviews && (
          <ProductReviews
            productId={product.id}
            name={product.name}
            open={product.published && !upcoming}
            viewer={
              session?.user
                ? {
                    id: session.user.id,
                    isMaker: onTeam,
                    isAdmin: isAdmin(session.user),
                  }
                : null
            }
            summary={reviews}
            reviews={reviews.reviews.map((review) => ({
              id: review.id,
              rating: review.rating,
              body: review.body,
              makerReply: review.makerReply,
              createdAt: review.createdAt.toISOString(),
              edited: review.editedAt
                ? review.editedAt.getTime() - review.createdAt.getTime() >
                  60_000
                : false,
              author: { id: review.user.id, name: review.user.name },
            }))}
          />
        )}

        <ProductComments
          productId={product.id}
          makerId={product.userId}
          makerIds={makerIds}
          open={product.published}
          initial={comments.map((comment) => ({
            id: comment.id,
            body: comment.body,
            createdAt: comment.createdAt.toISOString(),
            parentId: comment.parentId,
            author: comment.user,
          }))}
        />
        {similar.length > 0 && category && (
          <section className="product-similar" aria-labelledby="similar-title">
            <h2 id="similar-title">
              Similar {category.name} products
              <Link href={`/products/${product.id}/alternatives`}>
                Compare alternatives
              </Link>
            </h2>
            <LaunchList rows={similar} />
          </section>
        )}
      </article>
      {structured.map((data, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(data).replace(/</g, "\\u003c"),
          }}
        />
      ))}
    </LaunchShell>
  );
}
