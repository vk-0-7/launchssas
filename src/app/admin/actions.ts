"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { auth } from "~/lib/auth";
import {
  closeReport,
  DIRECTORY_STATUSES,
  hideLaunch,
  isAdmin,
  markRefunded,
  refundLaunch,
  removeComment,
  removeSampleProducts,
  restoreLaunch,
  retryEmail,
  setDirectoryStatus,
  type ActionResult,
  type DirectoryStatus,
} from "~/server/admin";
import { queueExistingMakerOffers } from "~/server/directory-offers";
import { deliverPendingEmails } from "~/server/email-notifications";
import {
  refundOrder,
  resolveTask,
  setSiteMode,
  SITE_MODES,
} from "~/server/directory/admin";

const text = (form: FormData, key: string, max = 500) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
};

/** Sends any emails the action queued, after the response. */
function sendQueued() {
  after(() => deliverPendingEmails());
}

/** Every action checks the session itself; the page check isn't enough. */
async function admin() {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!isAdmin(user)) notFound();
  return user!;
}

/** Goes back to the admin view the form was on, with the result shown. */
function back(form: FormData, result: ActionResult): never {
  const from = text(form, "back", 1000);
  const url = new URL(
    /^\/admin(?:\?|$)/.test(from) ? from : "/admin",
    "http://admin.local",
  );
  url.searchParams.set("notice", result.message);
  url.searchParams.set("ok", result.ok ? "1" : "0");
  redirect(url.pathname + url.search);
}

export async function hideLaunchAction(form: FormData) {
  const user = await admin();
  sendQueued();
  back(form, await hideLaunch(user.id, text(form, "id"), text(form, "note")));
}

export async function restoreLaunchAction(form: FormData) {
  const user = await admin();
  sendQueued();
  back(form, await restoreLaunch(user.id, text(form, "id")));
}

export async function refundLaunchAction(form: FormData) {
  const user = await admin();
  sendQueued();
  back(form, await refundLaunch(user.id, text(form, "id"), text(form, "note")));
}

export async function markRefundedAction(form: FormData) {
  const user = await admin();
  sendQueued();
  back(form, await markRefunded(user.id, text(form, "id"), text(form, "note")));
}

export async function deleteCommentAction(form: FormData) {
  const user = await admin();
  back(form, await removeComment(user.id, text(form, "id")));
}

export async function directoryStatusAction(form: FormData) {
  const user = await admin();
  sendQueued();
  const status = text(form, "status");
  if (!DIRECTORY_STATUSES.includes(status as DirectoryStatus))
    back(form, { ok: false, message: "Unknown status." });
  back(
    form,
    await setDirectoryStatus(
      user.id,
      text(form, "id"),
      status as DirectoryStatus,
      text(form, "note", 1000),
      form.get("notify") === "on",
    ),
  );
}

export async function retryEmailAction(form: FormData) {
  const user = await admin();
  const result = await retryEmail(user.id, text(form, "id"));
  if (result.ok) after(() => deliverPendingEmails());
  back(form, result);
}

/** The one-time directory offer to makers who launched before it existed. */
export async function sendExistingOffersAction(form: FormData) {
  await admin();
  const queued = await queueExistingMakerOffers();
  if (queued)
    after(async () => {
      // A big audience goes out over several batches.
      while ((await deliverPendingEmails(50)).length) continue;
    });
  back(form, {
    ok: true,
    message: queued
      ? `Sending the directory offer to ${queued} maker${queued === 1 ? "" : "s"}.`
      : "Nobody to send it to: every maker has had it, bought, or turned it off.",
  });
}

export async function removeSamplesAction(form: FormData) {
  const user = await admin();
  back(form, await removeSampleProducts(user.id));
}

export async function closeReportAction(form: FormData) {
  const user = await admin();
  const status =
    text(form, "status") === "dismissed" ? "dismissed" : "resolved";
  back(form, await closeReport(user.id, text(form, "id"), status));
}

export async function resolveTaskAction(form: FormData) {
  const user = await admin();
  const action = text(form, "action");
  const allowed = ["submitted", "live", "failed", "retry", "skip"] as const;
  const picked = allowed.find((value) => value === action);
  if (!picked) back(form, { ok: false, message: "Unknown action." });
  back(
    form,
    await resolveTask(
      user.id,
      text(form, "id"),
      picked,
      text(form, "listingUrl", 1000),
      text(form, "note", 300),
    ),
  );
}

export async function siteModeAction(form: FormData) {
  const user = await admin();
  const mode = SITE_MODES.find((value) => value === text(form, "mode"));
  if (!mode) back(form, { ok: false, message: "Unknown mode." });
  back(
    form,
    await setSiteMode(
      user.id,
      text(form, "domain"),
      mode,
      text(form, "notes", 1000),
    ),
  );
}

export async function refundOrderAction(form: FormData) {
  const user = await admin();
  back(
    form,
    await refundOrder(user.id, text(form, "id"), text(form, "manual") === "1"),
  );
}
