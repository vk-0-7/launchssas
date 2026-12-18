import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { LAUNCH_PLANS } from "~/config/pricing";
import { madeBy } from "~/server/co-makers";
import { db } from "~/server/db";
import {
  findBlockingLaunch,
  isUniqueViolation,
  lockWebsite,
  publishWith,
} from "~/server/publish";
import { bookWeek, parsePickedWeek, PICK_WEEKS } from "~/server/schedule";

type Tx = Prisma.TransactionClient;

/** A maker can relaunch this long after their last launch went live. */
export const RELAUNCH_COOLDOWN_DAYS = 30;
const COOLDOWN_MS = RELAUNCH_COOLDOWN_DAYS * 86_400_000;

/** Relaunches are Free or Premium; directories are ordered separately. */
export const RELAUNCH_PLANS = ["Free", "Premium"] as const;

export const relaunchInput = z.object({
  whatsNew: z
    .string()
    .trim()
    .min(20, "Tell people what’s new in at least 20 characters.")
    .max(600, "Keep what’s new under 600 characters."),
  plan: z.enum(RELAUNCH_PLANS),
  week: z.string().max(10).default(""),
});

export type RelaunchStatus =
  | { ok: true; launchedAt: Date }
  | {
      ok: false;
      reason:
        | "not_found"
        | "not_maker"
        | "not_live"
        | "relaunched"
        | "too_soon";
      /** For too_soon: when relaunching opens. */
      availableAt?: Date;
    };

/**
 * Whether `userId` may relaunch `productId` now. Only the launch's makers
 * (owner or accepted co-makers) can, only from the website's current live
 * launch, and only RELAUNCH_COOLDOWN_DAYS after it went live.
 */
export async function relaunchStatus(
  productId: string,
  userId: string,
  now = Date.now(),
  tx: Tx | typeof db = db,
): Promise<RelaunchStatus> {
  const launch = await tx.productLaunch.findUnique({
    where: { id: productId },
    select: {
      published: true,
      issue: true,
      supersededAt: true,
      createdAt: true,
    },
  });
  if (!launch) return { ok: false, reason: "not_found" };
  const maker = await tx.productLaunch.findFirst({
    where: { id: productId, ...madeBy(userId) },
    select: { id: true },
  });
  if (!maker) return { ok: false, reason: "not_maker" };
  if (launch.supersededAt) return { ok: false, reason: "relaunched" };
  if (!launch.published || launch.issue)
    return { ok: false, reason: "not_live" };
  const listing = await tx.catalogListing.findUnique({
    where: { slug: productId },
    select: { launchedAt: true },
  });
  const launchedAt = listing?.launchedAt ?? launch.createdAt;
  const availableAt = new Date(launchedAt.getTime() + COOLDOWN_MS);
  if (availableAt.getTime() > now)
    return { ok: false, reason: "too_soon", availableAt };
  return { ok: true, launchedAt };
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

/** The status in words, for the relaunch page and the API. */
export function relaunchMessage(status: RelaunchStatus) {
  if (status.ok) return "";
  switch (status.reason) {
    case "not_found":
      return "Launch not found.";
    case "not_maker":
      return "Only the makers of this launch can relaunch it.";
    case "not_live":
      return "Only a live launch can be relaunched.";
    case "relaunched":
      return "This launch was already relaunched. Relaunch the newest one instead.";
    case "too_soon":
      return `You can relaunch ${RELAUNCH_COOLDOWN_DAYS} days after your last launch went live, from ${dateFormat.format(status.availableAt)}.`;
  }
}

/**
 * The launch this one relaunched, and the relaunch that replaced it, if they
 * are live: links for the product page.
 */
export async function relaunchLinks(productId: string) {
  const [current, next] = await Promise.all([
    db.productLaunch.findUnique({
      where: { id: productId },
      select: {
        relaunchOf: { select: { id: true, published: true, issue: true } },
      },
    }),
    db.productLaunch.findFirst({
      where: { relaunchOfId: productId, published: true, issue: null },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    }),
  ]);
  const previous =
    current?.relaunchOf?.published && !current.relaunchOf.issue
      ? current.relaunchOf
      : null;
  const ids = [previous?.id, next?.id].filter((id): id is string => !!id);
  if (!ids.length) return { previous: null, next: null };
  const listings = await db.catalogListing.findMany({
    where: { slug: { in: ids } },
    select: { slug: true, launchedAt: true },
  });
  const when = (id: string) =>
    listings.find((row) => row.slug === id)?.launchedAt ?? null;
  return {
    previous: previous
      ? { id: previous.id, launchedAt: when(previous.id) }
      : null,
    next: next ? { id: next.id, launchedAt: when(next.id) } : null,
  };
}

export type RelaunchResult =
  | { ok: true; id: string; paid: boolean }
  | { ok: false; status: number; message: string };

/**
 * Creates the relaunch: a new launch of the same website, copied from the
 * current one, with the maker's note on what's new. Free relaunches publish
 * now (into the first week with a free spot); Premium ones wait for payment.
 * Runs under the website lock, like a first launch.
 */
export async function createRelaunch(
  previousId: string,
  userId: string,
  input: {
    whatsNew: string;
    plan: (typeof RELAUNCH_PLANS)[number];
    week: string;
  },
  now = Date.now(),
): Promise<RelaunchResult> {
  const picked = input.week ? parsePickedWeek(input.week, now) : null;
  if (input.week && picked === null)
    return {
      ok: false,
      status: 400,
      message: `Pick this week or one of the next ${PICK_WEEKS} weeks.`,
    };
  const total = LAUNCH_PLANS[input.plan].cents;
  try {
    return await db.$transaction(async (tx) => {
      const previous = await tx.productLaunch.findUnique({
        where: { id: previousId },
        select: {
          siteKey: true,
          userId: true,
          coMakers: {
            where: { acceptedAt: { not: null } },
            select: { email: true, userId: true },
          },
          name: true,
          tagline: true,
          website: true,
          logo: true,
          gallery: true,
          details: true,
        },
      });
      if (!previous)
        return {
          ok: false,
          status: 404,
          message: "Launch not found.",
        } as const;
      await lockWebsite(tx, previous.siteKey);
      const status = await relaunchStatus(previousId, userId, now, tx);
      if (!status.ok)
        return {
          ok: false,
          status: status.reason === "not_found" ? 404 : 409,
          message: relaunchMessage(status),
        } as const;
      const blocking = await findBlockingLaunch(
        tx,
        previous.siteKey,
        userId,
        previousId,
      );
      if (blocking)
        return {
          ok: false,
          status: 409,
          message: blocking.published
            ? "This website already has a newer launch."
            : "Someone else is launching this website right now.",
        } as const;
      const week = await bookWeek(tx, { free: !total, picked, now });
      const {
        siteKey: _siteKey,
        userId: previousOwner,
        coMakers: team,
        ...copy
      } = previous;
      const owner = await tx.user.findUnique({
        where: { id: previousOwner },
        select: { email: true },
      });
      // The whole team carries over: the old owner becomes a co-maker if a
      // co-maker relaunches, and nobody has to accept again.
      const crew = [
        ...(owner ? [{ email: owner.email, userId: previousOwner }] : []),
        ...team,
      ].filter((member) => member.userId !== userId);
      const created = await tx.productLaunch.create({
        data: {
          ...copy,
          details: copy.details as Prisma.InputJsonValue,
          userId,
          plan: input.plan,
          total,
          scheduledWeek: new Date(week),
          relaunchOfId: previousId,
          whatsNew: input.whatsNew,
          coMakers: {
            create: crew.map((member) => ({
              email: member.email.toLowerCase(),
              userId: member.userId,
              acceptedAt: new Date(),
            })),
          },
        },
        select: { id: true },
      });
      if (!total) await publishWith(tx, created.id);
      return { ok: true, id: created.id, paid: total > 0 } as const;
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return {
      ok: false,
      status: 409,
      message: "This website already has a newer launch.",
    };
  }
}
