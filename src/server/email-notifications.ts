import { createHmac, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { absoluteUrl } from "~/config/site";
import { env } from "~/env";
import { launchWeek, WEEK_MS, weekLabel } from "~/lib/launch-week";
import type { CoMakerPayload } from "~/server/co-makers";
import { db } from "~/server/db";
import {
  offerContent,
  type DirectoryOfferPayload,
} from "~/server/directory-offers";
import { notificationSender, sendEmail } from "~/server/email";
import {
  directoryOfferEmail,
  commentEmail,
  digestEmail,
  directoryOrderEmail,
  coMakerInviteEmail,
  directoryRequestEmail,
  launchStatusEmail,
  makerReportEmail,
  milestoneEmail,
  rankEmail,
  type EmailLinks,
  type EmailProduct,
  type RenderedEmail,
} from "~/server/email-templates";

type Tx = Prisma.TransactionClient;

export const MILESTONES = [1, 10, 50, 100, 500, 1000] as const;
/** Rank emails only count once a week has this many live launches. */
export const RANK_MIN_FIELD = 5;
/** At most this many comment emails per maker per hour; the rest are skipped. */
export const COMMENT_EMAILS_PER_HOUR = 10;
const MAX_ATTEMPTS = 3;
const HOUR = 60 * 60 * 1000;

export type EmailScope =
  | "comments"
  | "milestones"
  | "digest"
  | "reports"
  | "offers";
export const EMAIL_SCOPES: readonly EmailScope[] = [
  "comments",
  "milestones",
  "digest",
  "reports",
  "offers",
];
const SCOPE_OF = {
  comment: "comments",
  milestone: "milestones",
  rank: "milestones",
  digest: "digest",
  report: "reports",
  directory_offer: "offers",
} as const;

type CommentPayload = { commentId: string; reply: boolean };
type MilestonePayload = { count: number };
type RankPayload = { rank: 1 | 3; week: number };
type DigestPayload = { week: number; winners: string[] };
type ReportPayload = {
  week: number;
  lines: {
    id: string;
    views: number;
    clicks: number;
    votes: number;
    comments: number;
    previousViews: number;
    score: number;
  }[];
};
export type LaunchStatusPayload = {
  event: "hidden" | "restored" | "refunded";
  note?: string;
};
export type DirectoryRequestPayload = {
  status: "done" | "rejected";
  productName: string;
  website: string;
  note?: string;
};
export type DirectoryOrderPayload = {
  event: "paid" | "done";
  orderId: string;
  productName: string;
  live?: number;
  review?: number;
  failed?: number;
};
/** Service emails about someone's own launch or request: no opt-out. */
const SERVICE_KINDS = new Set([
  "launch_status",
  "directory_request",
  "directory_order",
  "co_maker_invite",
]);

/**
 * The milestone a new vote count has just reached, if any. A milestone also
 * counts for a few votes past it (10% of it), so a vote that lands one past
 * 100 because of a concurrent vote still celebrates 100.
 */
export function reachedMilestone(score: number) {
  const milestone = [...MILESTONES].reverse().find((m) => m <= score);
  if (!milestone) return null;
  return score < milestone + Math.max(1, Math.floor(milestone / 10))
    ? milestone
    : null;
}

/**
 * Queues milestone and weekly rank emails for a new upvote. Runs inside the
 * vote's transaction; dedupe keys make every email go out at most once.
 */
export async function queueVoteEmails(
  tx: Tx,
  {
    productId,
    makerId,
    voterId,
    score,
  }: { productId: string; makerId: string; voterId: string; score: number },
) {
  if (voterId === makerId) return;
  const rows: Prisma.EmailNotificationCreateManyInput[] = [];
  const milestone = reachedMilestone(score);
  if (milestone)
    rows.push({
      userId: makerId,
      productId,
      kind: "milestone",
      dedupeKey: `milestone:${productId}:${milestone}`,
      payload: { count: milestone } satisfies MilestonePayload,
    });

  const week = launchWeek();
  const field = await tx.catalogListing.findMany({
    where: {
      kind: "product",
      sample: false,
      launchedAt: { gte: new Date(week), lt: new Date(week + WEEK_MS) },
    },
    orderBy: [{ featured: "desc" }, { score: "desc" }, { name: "asc" }],
    select: { slug: true },
  });
  const position = field.findIndex((row) => row.slug === productId);
  if (field.length >= RANK_MIN_FIELD && position >= 0 && position < 3) {
    const rank = position === 0 ? 1 : 3;
    rows.push({
      userId: makerId,
      productId,
      kind: "rank",
      dedupeKey: `rank:${productId}:${rank === 1 ? "1" : "top3"}`,
      payload: { rank, week } satisfies RankPayload,
    });
    // Reaching #1 already says "top 3"; don't follow it with a lesser email.
    if (rank === 1)
      rows.push({
        userId: makerId,
        productId,
        kind: "rank",
        dedupeKey: `rank:${productId}:top3`,
        payload: { rank: 3, week } satisfies RankPayload,
        status: "skipped",
        error: "superseded",
      });
  }
  if (rows.length)
    await tx.emailNotification.createMany({ data: rows, skipDuplicates: true });
}

/** Queues an email to the maker about a comment by someone else. */
export async function queueCommentEmail(
  tx: Tx,
  {
    productId,
    makerId,
    actorId,
    commentId,
    reply,
  }: {
    productId: string;
    makerId: string;
    actorId: string;
    commentId: string;
    reply: boolean;
  },
) {
  if (actorId === makerId) return;
  await tx.emailNotification.create({
    data: {
      userId: makerId,
      productId,
      kind: "comment",
      dedupeKey: `comment:${commentId}`,
      payload: { commentId, reply } satisfies CommentPayload,
    },
  });
}

function secret() {
  return env.AUTH_SECRET ?? "listmysaas-development-secret";
}

export function unsubscribeToken(userId: string, scope: EmailScope) {
  return createHmac("sha256", secret())
    .update(`email-unsubscribe:${userId}:${scope}`)
    .digest("base64url");
}

export function verifyUnsubscribeToken(
  userId: string,
  scope: string,
  token: string,
): scope is EmailScope {
  if (!EMAIL_SCOPES.includes(scope as EmailScope)) return false;
  const expected = Buffer.from(unsubscribeToken(userId, scope as EmailScope));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function unsubscribeQuery(userId: string, scope: EmailScope) {
  return new URLSearchParams({
    u: userId,
    s: scope,
    t: unsubscribeToken(userId, scope),
  }).toString();
}

export async function getEmailPreferences(userId: string) {
  const row = await db.emailPreference.findUnique({ where: { userId } });
  return {
    comments: row?.comments ?? true,
    milestones: row?.milestones ?? true,
    digest: row?.digest ?? true,
    reports: row?.reports ?? true,
    offers: row?.offers ?? true,
  };
}

export async function setEmailPreferences(
  userId: string,
  changes: Partial<Record<EmailScope, boolean>>,
) {
  const row = await db.emailPreference.upsert({
    where: { userId },
    create: { userId, ...changes },
    update: changes,
  });
  return {
    comments: row.comments,
    milestones: row.milestones,
    digest: row.digest,
    reports: row.reports,
    offers: row.offers,
  };
}

type Outcome = { status: "sent" | "skipped" | "failed"; error?: string };

type OutboxRow = {
  userId: string | null;
  toEmail?: string | null;
  kind: string;
  payload: Prisma.JsonValue;
  product: {
    id: string;
    name: string;
    tagline: string;
    published: boolean;
  } | null;
};

function emailProduct(product: { id: string; name: string; tagline: string }) {
  return {
    id: product.id,
    name: product.name,
    tagline: product.tagline,
    url: absoluteUrl(`/products/${product.id}`),
    logoUrl: absoluteUrl(`/api/products/${product.id}/logo`),
  } satisfies EmailProduct;
}

/** Footer links for emails people can turn off. */
function optionalLinks(
  userId: string,
  scope: EmailScope,
  reason: string,
  unsubscribeLabel: string,
): EmailLinks {
  return {
    siteUrl: absoluteUrl("/"),
    logoUrl: absoluteUrl("/email/logo.png"),
    settingsUrl: absoluteUrl("/dashboard/settings#email-settings"),
    unsubscribeUrl: absoluteUrl(
      `/unsubscribe?${unsubscribeQuery(userId, scope)}`,
    ),
    reason,
    unsubscribeLabel,
  };
}

/** Footer for service emails about someone's own launch or request. */
function serviceLinks(reason: string): EmailLinks {
  return {
    siteUrl: absoluteUrl("/"),
    logoUrl: absoluteUrl("/email/logo.png"),
    reason,
  };
}

async function render(row: OutboxRow): Promise<RenderedEmail | string> {
  if (row.kind === "directory_offer") {
    if (!row.userId) return "no_recipient";
    const payload = row.payload as DirectoryOfferPayload;
    const content = await offerContent(
      row.userId,
      payload,
      row.product?.id ?? null,
    );
    if (typeof content === "string") return content;
    return directoryOfferEmail({
      links: optionalLinks(
        row.userId,
        "offers",
        payload.trigger === "free_done"
          ? `you used GetLaunched’s free directory submissions for ${content.productName}`
          : `you launched ${content.productName} on GetLaunched`,
        "directory offers",
      ),
      ...content,
    });
  }
  if (row.kind === "launch_status") {
    if (!row.product) return "product_deleted";
    const { event, note } = row.payload as LaunchStatusPayload;
    return launchStatusEmail({
      product: emailProduct(row.product),
      links: serviceLinks(`you launched ${row.product.name} on GetLaunched`),
      event,
      note: note ?? "",
      dashboardUrl: absoluteUrl("/dashboard"),
    });
  }
  if (row.kind === "directory_request") {
    const payload = row.payload as DirectoryRequestPayload;
    return directoryRequestEmail({
      links: serviceLinks(
        `you asked GetLaunched to list ${payload.productName} on directories`,
      ),
      ...payload,
      note: payload.note ?? "",
      directoriesUrl: absoluteUrl("/directories"),
    });
  }
  if (row.kind === "directory_order") {
    const payload = row.payload as DirectoryOrderPayload;
    return directoryOrderEmail({
      links: serviceLinks(
        `you ordered directory submissions for ${payload.productName} on GetLaunched`,
      ),
      ...payload,
      orderUrl: absoluteUrl(`/dashboard/directories/${payload.orderId}`),
    });
  }
  if (row.kind === "co_maker_invite") {
    const pending = await db.productCoMaker.findFirst({
      where: {
        productId: row.product?.id ?? "",
        email: row.toEmail ?? "",
        acceptedAt: null,
      },
      select: { id: true },
    });
    if (!pending) return "invite_gone";
    const payload = row.payload as CoMakerPayload;
    return coMakerInviteEmail({
      links: serviceLinks(
        `${payload.inviterName} listed this address as a maker of ${payload.productName}`,
      ),
      ...payload,
      answerUrl: absoluteUrl("/dashboard#invites"),
    });
  }
  const scope = SCOPE_OF[row.kind as keyof typeof SCOPE_OF];
  if (!scope || !row.userId) return "unknown_kind";
  if (row.kind === "digest") {
    const { week, winners } = row.payload as DigestPayload;
    const products = await db.productLaunch.findMany({
      where: { id: { in: winners }, published: true },
      select: { id: true, name: true, tagline: true },
    });
    const scores = await db.catalogListing.findMany({
      where: { slug: { in: winners } },
      select: { slug: true, score: true },
    });
    const ranked = winners.flatMap((id, index) => {
      const product = products.find((item) => item.id === id);
      return product
        ? [
            {
              rank: index + 1,
              product: emailProduct(product),
              score: scores.find((item) => item.slug === id)?.score ?? 0,
            },
          ]
        : [];
    });
    if (!ranked.length) return "winners_unavailable";
    const weekParam = new Date(week).toISOString().slice(0, 10);
    return digestEmail({
      links: optionalLinks(
        row.userId,
        scope,
        "you have a GetLaunched account",
        "the weekly winners email",
      ),
      week: weekLabel(week),
      winners: ranked,
      weekUrl: absoluteUrl(`/?week=${weekParam}`),
      launchUrl: absoluteUrl("/dashboard/product/new"),
    });
  }
  if (row.kind === "report") {
    const { week, lines } = row.payload as ReportPayload;
    const products = await db.productLaunch.findMany({
      where: {
        id: { in: lines.map((line) => line.id) },
        userId: row.userId,
        published: true,
      },
      select: { id: true, name: true, tagline: true },
    });
    const shown = lines.flatMap((line) => {
      const product = products.find((item) => item.id === line.id);
      return product ? [{ ...line, product: emailProduct(product) }] : [];
    });
    if (!shown.length) return "product_unpublished";
    return makerReportEmail({
      links: optionalLinks(
        row.userId,
        scope,
        "you launched on GetLaunched",
        "the weekly launch report",
      ),
      week: weekLabel(week),
      lines: shown,
      dashboardUrl: absoluteUrl("/dashboard"),
    });
  }
  if (!row.product?.published) return "product_unpublished";
  const product = emailProduct(row.product);
  const launched = `you launched ${row.product.name} on GetLaunched`;
  if (row.kind === "comment") {
    const { commentId, reply } = row.payload as CommentPayload;
    const comment = await db.productComment.findUnique({
      where: { id: commentId },
      select: { body: true, user: { select: { name: true } } },
    });
    if (!comment) return "comment_deleted";
    return commentEmail({
      product,
      links: optionalLinks(row.userId, scope, launched, "comment emails"),
      actor: comment.user.name?.trim() ?? "Someone",
      body: comment.body,
      commentUrl: `${product.url}#comment-${commentId}`,
      reply,
    });
  }
  const milestoneLinks = optionalLinks(
    row.userId,
    scope,
    launched,
    "upvote and ranking emails",
  );
  if (row.kind === "milestone")
    return milestoneEmail({
      product,
      links: milestoneLinks,
      count: (row.payload as MilestonePayload).count,
    });
  if (row.kind === "rank") {
    const { rank, week } = row.payload as RankPayload;
    if (week !== launchWeek()) return "week_ended";
    return rankEmail({
      product,
      links: milestoneLinks,
      rank,
      week: weekLabel(week),
    });
  }
  return "unknown_kind";
}

/** A send that hasn't finished after this long is assumed to have crashed. */
const STALE_CLAIM_MS = 10 * 60 * 1000;

async function deliver(id: string): Promise<Outcome | null> {
  // Claim the row so two workers never send the same email. A claim that
  // never finished (the server stopped mid-send) can be taken over.
  const now = new Date();
  const { count } = await db.emailNotification.updateMany({
    where: {
      id,
      OR: [
        { status: { in: ["pending", "failed"] } },
        {
          status: "sending",
          claimedAt: { lt: new Date(now.getTime() - STALE_CLAIM_MS) },
        },
      ],
    },
    data: { status: "sending", claimedAt: now, attempts: { increment: 1 } },
  });
  if (!count) return null;
  const row = await db.emailNotification.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      userId: true,
      toEmail: true,
      kind: true,
      payload: true,
      user: { select: { email: true } },
      product: {
        select: { id: true, name: true, tagline: true, published: true },
      },
    },
  });
  const outcome = await (async (): Promise<Outcome> => {
    const to = row.user?.email ?? row.toEmail;
    if (!to) return { status: "skipped", error: "no_recipient" };
    const scope = SCOPE_OF[row.kind as keyof typeof SCOPE_OF] as
      | EmailScope
      | undefined;
    if (!scope && !SERVICE_KINDS.has(row.kind))
      return { status: "skipped", error: "unknown_kind" };
    if (scope) {
      if (!row.userId) return { status: "skipped", error: "no_recipient" };
      const preferences = await getEmailPreferences(row.userId);
      if (!preferences[scope]) return { status: "skipped", error: "opted_out" };
    }
    const from = notificationSender();
    if (!from) return { status: "skipped", error: "sender_not_configured" };
    if (row.kind === "comment" && row.userId) {
      const recent = await db.emailNotification.count({
        where: {
          userId: row.userId,
          kind: "comment",
          status: "sent",
          sentAt: { gte: new Date(Date.now() - HOUR) },
        },
      });
      if (recent >= COMMENT_EMAILS_PER_HOUR)
        return { status: "skipped", error: "rate_limited" };
    }
    const email = await render(row);
    if (typeof email === "string") return { status: "skipped", error: email };
    const headers =
      scope && row.userId
        ? [
            {
              Name: "List-Unsubscribe",
              Value: `<${absoluteUrl(`/api/email/unsubscribe?${unsubscribeQuery(row.userId, scope)}`)}>`,
            },
            {
              Name: "List-Unsubscribe-Post",
              Value: "List-Unsubscribe=One-Click",
            },
          ]
        : [];
    try {
      await sendEmail({ from, to, ...email, headers });
      return { status: "sent" };
    } catch (error) {
      return {
        status: "failed",
        error: (error instanceof Error ? error.message : String(error)).slice(
          0,
          500,
        ),
      };
    }
  })();
  await db.emailNotification.update({
    where: { id },
    data: {
      status: outcome.status,
      error: outcome.error ?? null,
      sentAt: outcome.status === "sent" ? new Date() : null,
    },
  });
  return outcome;
}

/**
 * Sends queued notification emails. Called after the response of the request
 * that queued them; failed sends are retried (up to 3 attempts in a day) the
 * next time anything is delivered.
 */
export async function deliverPendingEmails(limit = 25) {
  const rows = await db.emailNotification.findMany({
    where: {
      OR: [
        { status: "pending" },
        {
          status: "failed",
          attempts: { lt: MAX_ATTEMPTS },
          createdAt: { gte: new Date(Date.now() - 24 * HOUR) },
        },
        {
          status: "sending",
          attempts: { lt: MAX_ATTEMPTS },
          claimedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) },
        },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
  const results: Outcome[] = [];
  for (const { id } of rows) {
    try {
      const outcome = await deliver(id);
      if (outcome) results.push(outcome);
    } catch (error) {
      console.error("Notification email failed", id, error);
    }
  }
  return results;
}

/** Queued digests only go out in the first days of the new week. */
const DIGEST_WINDOW_MS = 3 * 24 * HOUR;

/**
 * Queues the weekly winners email (last week's top 3) for everyone who hasn't
 * turned it off. Safe to call any number of times: each person gets one per
 * week. Returns how many emails were queued.
 */
export async function queueWeeklyDigest(now = Date.now()) {
  const thisWeek = launchWeek(now);
  if (now - thisWeek > DIGEST_WINDOW_MS) return { queued: 0, reason: "late" };
  const week = thisWeek - WEEK_MS;
  const top = await db.catalogListing.findMany({
    where: {
      kind: "product",
      sample: false,
      launchedAt: { gte: new Date(week), lt: new Date(thisWeek) },
    },
    orderBy: [{ featured: "desc" }, { score: "desc" }, { name: "asc" }],
    take: 3,
    select: { slug: true },
  });
  if (!top.length) return { queued: 0, reason: "no_launches" };
  const winners = top.map((row) => row.slug);
  let queued = 0;
  let cursor: string | undefined;
  for (;;) {
    const users = await db.user.findMany({
      where: { NOT: { emailPreference: { digest: false } } },
      orderBy: { id: "asc" },
      take: 500,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      select: { id: true },
    });
    if (!users.length) break;
    cursor = users.at(-1)!.id;
    const { count } = await db.emailNotification.createMany({
      data: users.map((user) => ({
        userId: user.id,
        productId: winners[0],
        kind: "digest",
        dedupeKey: `digest:${week}:${user.id}`,
        payload: { week, winners } satisfies DigestPayload,
      })),
      skipDuplicates: true,
    });
    queued += count;
  }
  return { queued, reason: null };
}

/** A report lists at most this many launches, busiest first. */
const REPORT_MAX_LINES = 10;

/**
 * Queues the Monday report for every maker whose live launches had any
 * views, clicks, upvotes or comments last week. Safe to call any number of
 * times: each maker gets one per week. The numbers are taken now, so the
 * email shows the finished week even if it goes out later.
 */
export async function queueMakerReports(now = Date.now()) {
  const thisWeek = launchWeek(now);
  if (now - thisWeek > DIGEST_WINDOW_MS) return { queued: 0, reason: "late" };
  const week = thisWeek - WEEK_MS;
  const previous = week - WEEK_MS;
  const range = (from: number, to: number) => ({
    gte: new Date(from),
    lt: new Date(to),
  });
  // Start from last week's activity, so quiet launches cost nothing.
  const [stats, votes, comments] = await Promise.all([
    db.productStat.groupBy({
      by: ["productId"],
      where: { day: range(week, thisWeek) },
      _sum: { views: true, clicks: true },
    }),
    db.productVote.groupBy({
      by: ["productId"],
      where: { createdAt: range(week, thisWeek) },
      _count: { _all: true },
    }),
    db.productComment.findMany({
      where: { createdAt: range(week, thisWeek) },
      select: { productId: true, userId: true },
    }),
  ]);
  const active = [
    ...new Set([
      ...stats.map((row) => row.productId),
      ...votes.map((row) => row.productId),
      ...comments.map((row) => row.productId),
    ]),
  ];
  if (!active.length) return { queued: 0, reason: "no_activity" };
  const [listings, launches, optedOut, previousStats] = await Promise.all([
    db.catalogListing.findMany({
      where: { slug: { in: active }, kind: "product", sample: false },
      select: { slug: true, score: true },
    }),
    db.productLaunch.findMany({
      where: { id: { in: active }, published: true, issue: null },
      select: { id: true, userId: true },
    }),
    db.emailPreference.findMany({
      where: { reports: false },
      select: { userId: true },
    }),
    db.productStat.groupBy({
      by: ["productId"],
      where: { productId: { in: active }, day: range(previous, week) },
      _sum: { views: true },
    }),
  ]);
  const skip = new Set(optedOut.map((row) => row.userId));
  const score = new Map(listings.map((row) => [row.slug, row.score]));
  const weekStats = new Map(stats.map((row) => [row.productId, row._sum]));
  const lastViews = new Map(
    previousStats.map((row) => [row.productId, row._sum.views ?? 0]),
  );
  const voteCount = new Map(
    votes.map((row) => [row.productId, row._count._all]),
  );
  const byMaker = new Map<string, ReportPayload["lines"]>();
  for (const launch of launches) {
    // Hidden and sample launches have no "product" listing: no report.
    if (skip.has(launch.userId) || !score.has(launch.id)) continue;
    const stat = weekStats.get(launch.id);
    const line = {
      id: launch.id,
      views: stat?.views ?? 0,
      clicks: stat?.clicks ?? 0,
      votes: voteCount.get(launch.id) ?? 0,
      // The maker's own replies aren't news to them.
      comments: comments.filter(
        (row) => row.productId === launch.id && row.userId !== launch.userId,
      ).length,
      previousViews: lastViews.get(launch.id) ?? 0,
      score: score.get(launch.id) ?? 0,
    };
    if (!line.views && !line.clicks && !line.votes && !line.comments) continue;
    byMaker.set(launch.userId, [...(byMaker.get(launch.userId) ?? []), line]);
  }
  if (!byMaker.size) return { queued: 0, reason: "no_activity" };
  const { count } = await db.emailNotification.createMany({
    data: [...byMaker].map(([userId, lines]) => {
      const busiest = lines
        .sort((a, b) => b.views - a.views || b.votes - a.votes)
        .slice(0, REPORT_MAX_LINES);
      return {
        userId,
        productId: busiest[0]!.id,
        kind: "report",
        dedupeKey: `report:${week}:${userId}`,
        payload: { week, lines: busiest } satisfies ReportPayload,
      };
    }),
    skipDuplicates: true,
  });
  return { queued: count, reason: null };
}
