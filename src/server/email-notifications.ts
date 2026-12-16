import { createHmac, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { absoluteUrl } from "~/config/site";
import { env } from "~/env";
import { launchWeek, WEEK_MS, weekLabel } from "~/lib/launch-week";
import { db } from "~/server/db";
import { notificationSender, sendEmail } from "~/server/email";
import {
  commentEmail,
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

export type EmailScope = "comments" | "milestones";
const SCOPE_OF = {
  comment: "comments",
  milestone: "milestones",
  rank: "milestones",
} as const;

type CommentPayload = { commentId: string; reply: boolean };
type MilestonePayload = { count: number };
type RankPayload = { rank: 1 | 3; week: number };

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
  if (scope !== "comments" && scope !== "milestones") return false;
  const expected = Buffer.from(unsubscribeToken(userId, scope));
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
  return { comments: row.comments, milestones: row.milestones };
}

type Outcome = { status: "sent" | "skipped" | "failed"; error?: string };

async function render(row: {
  userId: string;
  kind: string;
  payload: Prisma.JsonValue;
  product: { id: string; name: string; tagline: string; published: boolean };
}): Promise<RenderedEmail | string> {
  if (!row.product.published) return "product_unpublished";
  const product: EmailProduct = {
    id: row.product.id,
    name: row.product.name,
    tagline: row.product.tagline,
    url: absoluteUrl(`/products/${row.product.id}`),
    logoUrl: absoluteUrl(`/api/products/${row.product.id}/logo`),
  };
  const scope = SCOPE_OF[row.kind as keyof typeof SCOPE_OF];
  const links = (reason: string, unsubscribeLabel: string): EmailLinks => ({
    siteUrl: absoluteUrl("/"),
    logoUrl: absoluteUrl("/email/logo.png"),
    settingsUrl: absoluteUrl("/dashboard#email-settings"),
    unsubscribeUrl: absoluteUrl(
      `/unsubscribe?${unsubscribeQuery(row.userId, scope)}`,
    ),
    reason,
    unsubscribeLabel,
  });
  const launched = `you launched ${row.product.name} on ListMySaaS`;
  if (row.kind === "comment") {
    const { commentId, reply } = row.payload as CommentPayload;
    const comment = await db.productComment.findUnique({
      where: { id: commentId },
      select: { body: true, user: { select: { name: true } } },
    });
    if (!comment) return "comment_deleted";
    return commentEmail({
      product,
      links: links(launched, "comment emails"),
      actor: comment.user.name?.trim() ?? "Someone",
      body: comment.body,
      commentUrl: `${product.url}#comment-${commentId}`,
      reply,
    });
  }
  const milestoneLinks = links(launched, "upvote and ranking emails");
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

async function deliver(id: string): Promise<Outcome | null> {
  // Claim the row so two workers never send the same email.
  const { count } = await db.emailNotification.updateMany({
    where: { id, status: { in: ["pending", "failed"] } },
    data: { status: "sending", attempts: { increment: 1 } },
  });
  if (!count) return null;
  const row = await db.emailNotification.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      userId: true,
      kind: true,
      payload: true,
      user: { select: { email: true } },
      product: {
        select: { id: true, name: true, tagline: true, published: true },
      },
    },
  });
  const outcome = await (async (): Promise<Outcome> => {
    const scope = SCOPE_OF[row.kind as keyof typeof SCOPE_OF];
    if (!scope) return { status: "skipped", error: "unknown_kind" };
    const preferences = await getEmailPreferences(row.userId);
    if (!preferences[scope]) return { status: "skipped", error: "opted_out" };
    const from = notificationSender();
    if (!from) return { status: "skipped", error: "sender_not_configured" };
    if (row.kind === "comment") {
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
    const unsubscribe = absoluteUrl(
      `/api/email/unsubscribe?${unsubscribeQuery(row.userId, scope)}`,
    );
    try {
      await sendEmail({
        from,
        to: row.user.email,
        ...email,
        headers: [
          { Name: "List-Unsubscribe", Value: `<${unsubscribe}>` },
          {
            Name: "List-Unsubscribe-Post",
            Value: "List-Unsubscribe=One-Click",
          },
        ],
      });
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
