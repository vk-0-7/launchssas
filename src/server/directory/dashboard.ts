import { reasonText } from "~/config/directory-reasons";
import { classifyMail } from "~/lib/directory-mail";
import type { OrderView } from "~/lib/order-view";
import { db } from "~/server/db";
import { sameSite } from "./hosts";
import { ensureInbox, inboxAddress, recentInboxMail } from "./inbox";
import { isFreeGift, loadOrder, taskGroup } from "./orders";

const MAIL_SHOWN = 200;

/** Everything the customer's directory dashboard shows, or null. */
export async function loadDashboard(
  id: string,
  userId: string,
): Promise<OrderView | null> {
  const order = await loadOrder(id, userId);
  if (!order) return null;
  const inbox = await ensureInbox(userId);
  // Our own forwarding tests aren't directory mail.
  const mailWhere = {
    userId,
    NOT: { subject: { startsWith: "Forwarding check LMS-" } },
  };
  const [setupMail, mail, mailCount, proofs, queueAhead] = await Promise.all([
    recentInboxMail(userId),
    db.inboundEmail.findMany({
      where: mailWhere,
      orderBy: { receivedAt: "desc" },
      take: MAIL_SHOWN,
      select: {
        id: true,
        fromAddress: true,
        fromDomain: true,
        subject: true,
        text: true,
        codes: true,
        receivedAt: true,
      },
    }),
    db.inboundEmail.count({ where: mailWhere }),
    db.directoryTask.findMany({
      where: {
        orderId: id,
        proof: { not: null },
        status: { in: ["submitted", "live"] },
      },
      select: { id: true },
    }),
    order.paidAt && order.status === "paid" && !order.completedAt
      ? db.directoryOrder.count({
          where: {
            status: "paid",
            completedAt: null,
            tasks: { some: { status: { in: ["queued", "running"] } } },
            // The queue runs paid orders first, then free ones, each by date.
            OR:
              order.priceCents === 0
                ? [{ priceCents: { gt: 0 } }, { paidAt: { lt: order.paidAt } }]
                : [{ priceCents: { gt: 0 }, paidAt: { lt: order.paidAt } }],
          },
        })
      : 0,
  ]);
  const withProof = new Set(proofs.map((task) => task.id));
  const address = inboxAddress(inbox.token);
  const waitsForEmail = (task: (typeof order.tasks)[number]) =>
    task.status === "queued" &&
    inbox.status !== "verified" &&
    (!address || task.access === "account" || task.reason === "email_needed");
  const details = order.details as Record<string, string | undefined>;
  return {
    id: order.id,
    name: order.name,
    website: order.website,
    logo: order.logo,
    status: order.status,
    issue: order.issue,
    limit: order.directoryLimit,
    // The free gift, not upgraded yet: the dashboard offers the paid plans.
    free: isFreeGift(order.checkoutId) && order.priceCents === 0,
    paidAt: order.paidAt?.toISOString() ?? null,
    completedAt: order.completedAt?.toISOString() ?? null,
    now: new Date().toISOString(),
    details: {
      tagline: order.tagline,
      description: order.description,
      tags: details.tags ?? "",
      twitter: details.twitter ?? "",
      makerName: details.makerName ?? "",
      city: details.city ?? "",
      pricing: details.pricing ?? "",
      phone: details.phone ?? "",
      address: details.address ?? "",
    },
    queueAhead,
    phoneWanted: order.tasks.filter((task) => task.reason === "phone_required")
      .length,
    tasks: order.tasks.map((task) => ({
      id: task.id,
      site: task.siteName,
      domain: task.siteDomain,
      account: task.access === "account",
      group: taskGroup(task.status),
      running: task.status === "running",
      stage:
        task.status === "running"
          ? "running"
          : task.status === "needs_manual"
            ? "team"
            : task.status === "queued"
              ? task.attempts
                ? "retry"
                : "queued"
              : null,
      needsEmail: waitsForEmail(task),
      reason:
        task.status === "needs_manual" && task.reason === "human_check"
          ? "Our team is passing a human check on this directory by hand."
          : (reasonText(waitsForEmail(task) ? "email_needed" : task.reason) ??
            task.note),
      listingUrl: task.listingUrl,
      proof: withProof.has(task.id),
      checked: !!task.checkedAt,
      submittedAt: (task.submittedAt ?? task.liveAt)?.toISOString() ?? null,
      liveAt:
        task.status === "live"
          ? (task.liveAt ?? task.updatedAt).toISOString()
          : null,
      updatedAt: task.updatedAt.toISOString(),
    })),
    inbox: {
      address,
      listingEmail: inbox.listingEmail,
      status: inbox.status,
      verifySentAt: inbox.verifySentAt?.toISOString() ?? null,
      mail: setupMail.map((item) => ({
        ...item,
        codes: item.codes as string[],
        receivedAt: item.receivedAt.toISOString(),
      })),
    },
    mailCount,
    mail: mail.map((item) => {
      const codes = item.codes as string[];
      const task = order.tasks.find((row) =>
        sameSite(item.fromDomain, row.siteDomain),
      );
      return {
        id: item.id,
        from: item.fromAddress,
        site: task?.siteName ?? null,
        subject: item.subject || "(no subject)",
        text: item.text.trim().slice(0, 800),
        receivedAt: item.receivedAt.toISOString(),
        // The agent used the email if that directory's submission went in.
        handled: task?.status === "submitted" || task?.status === "live",
        ...classifyMail({
          from: item.fromAddress,
          subject: item.subject,
          text: item.text,
          codes,
        }),
      };
    }),
  };
}

/** The screenshot taken after submitting, as JPEG bytes. */
export async function loadProof(
  orderId: string,
  taskId: string,
  userId: string,
) {
  if (![orderId, taskId].every((id) => /^[a-z0-9]{1,40}$/i.test(id)))
    return null;
  const task = await db.directoryTask.findFirst({
    where: {
      id: taskId,
      orderId,
      order: { userId },
      status: { in: ["submitted", "live"] },
    },
    select: { proof: true },
  });
  const data = /^data:image\/jpeg;base64,(.+)$/.exec(task?.proof ?? "")?.[1];
  return data ? Buffer.from(data, "base64") : null;
}
