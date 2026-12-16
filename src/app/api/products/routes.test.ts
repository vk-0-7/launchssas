import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  setVote: vi.fn(),
  addComment: vi.fn(),
  deleteComment: vi.fn(),
  votedProductIds: vi.fn(),
  listNotifications: vi.fn(),
  markNotificationsRead: vi.fn(),
  after: vi.fn(),
  deliverPendingEmails: vi.fn(),
}));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("~/server/email-notifications", () => ({
  deliverPendingEmails: mocks.deliverPendingEmails,
}));
vi.mock("~/lib/auth", () => ({ auth: { api: { getSession: mocks.session } } }));
vi.mock("~/server/engagement", async () => {
  const { z } = await import("zod");
  return {
    commentBody: z.string().trim().min(1).max(1000),
    commentId: z.string().regex(/^[a-z0-9]{1,40}$/i),
    listNotifications: mocks.listNotifications,
    markNotificationsRead: mocks.markNotificationsRead,
    setVote: mocks.setVote,
    addComment: mocks.addComment,
    deleteComment: mocks.deleteComment,
    votedProductIds: mocks.votedProductIds,
  };
});
import * as vote from "./[id]/vote/route";
import * as comments from "./[id]/comments/route";
import * as comment from "./[id]/comments/[commentId]/route";
import * as votes from "./votes/route";
import * as notifications from "../notifications/route";
import * as markRead from "../notifications/read/route";

const params = { params: Promise.resolve({ id: "prod1" }) };
const user = { id: "u1", name: "Ada", image: null, email: "ada@example.com" };
const post = (body: unknown) =>
  new Request("http://localhost/api/products/prod1/comments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const plain = new Request("http://localhost/api/products/prod1/vote");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ user });
});

it("asks signed-out visitors to sign in before voting or commenting", async () => {
  mocks.session.mockResolvedValue(null);
  expect((await vote.PUT(plain, params)).status).toBe(401);
  expect((await vote.DELETE(plain, params)).status).toBe(401);
  expect((await comments.POST(post({ body: "Hi" }), params)).status).toBe(401);
  expect(
    (
      await comment.DELETE(plain, {
        params: Promise.resolve({ id: "prod1", commentId: "c1" }),
      })
    ).status,
  ).toBe(401);
  expect(mocks.setVote).not.toHaveBeenCalled();
  expect(mocks.addComment).not.toHaveBeenCalled();
});

it("upvotes with PUT and removes the upvote with DELETE", async () => {
  mocks.setVote.mockResolvedValue({ voted: true, score: 3 });
  const response = await vote.PUT(plain, params);
  expect(await response.json()).toEqual({ voted: true, score: 3 });
  expect(mocks.setVote).toHaveBeenCalledWith("prod1", "u1", true);
  expect(mocks.after).toHaveBeenCalledTimes(1);
  await (mocks.after.mock.calls[0]![0] as () => Promise<void>)();
  expect(mocks.deliverPendingEmails).toHaveBeenCalled();
  await vote.DELETE(plain, params);
  expect(mocks.setVote).toHaveBeenLastCalledWith("prod1", "u1", false);
  expect(mocks.after).toHaveBeenCalledTimes(1);
  mocks.setVote.mockResolvedValue(null);
  expect((await vote.PUT(plain, params)).status).toBe(404);
});

it("rejects empty or overlong comments", async () => {
  expect((await comments.POST(post({ body: "   " }), params)).status).toBe(400);
  expect(
    (await comments.POST(post({ body: "x".repeat(1001) }), params)).status,
  ).toBe(400);
  expect(mocks.addComment).not.toHaveBeenCalled();
});

it("posts a comment without exposing the author's email", async () => {
  mocks.addComment.mockResolvedValue({
    ok: true,
    comment: { id: "c1", body: "Nice", createdAt: new Date(0) },
  });
  const response = await comments.POST(post({ body: "  Nice  " }), params);
  expect(response.status).toBe(201);
  expect(mocks.addComment).toHaveBeenCalledWith(
    "prod1",
    "u1",
    "Nice",
    undefined,
  );
  const text = await response.text();
  expect(text).toContain('"name":"Ada"');
  expect(text).not.toContain("ada@example.com");
  expect(mocks.after).toHaveBeenCalledTimes(1);
});

it("returns 429 when someone comments too fast", async () => {
  mocks.addComment.mockResolvedValue({ ok: false, reason: "rate_limited" });
  expect((await comments.POST(post({ body: "Hi" }), params)).status).toBe(429);
});

it("only lets the author or maker delete a comment", async () => {
  const context = { params: Promise.resolve({ id: "prod1", commentId: "c1" }) };
  mocks.deleteComment.mockResolvedValue("forbidden");
  expect((await comment.DELETE(plain, context)).status).toBe(403);
  mocks.deleteComment.mockResolvedValue("deleted");
  expect((await comment.DELETE(plain, context)).status).toBe(204);
});

it("lists the visitor's own votes and nothing for signed-out visitors", async () => {
  mocks.votedProductIds.mockResolvedValue(["a1"]);
  const request = new Request(
    "http://localhost/api/products/votes?ids=a1,b2,bad%20id",
  );
  expect(await (await votes.GET(request)).json()).toEqual({ voted: ["a1"] });
  expect(mocks.votedProductIds).toHaveBeenCalledWith("u1", ["a1", "b2"]);
  mocks.session.mockResolvedValue(null);
  expect(await (await votes.GET(request)).json()).toEqual({ voted: [] });
});

it("posts a reply to a comment and reports a deleted parent", async () => {
  mocks.addComment.mockResolvedValue({
    ok: true,
    comment: {
      id: "c2",
      body: "Thanks",
      createdAt: new Date(0),
      parentId: "c1",
    },
  });
  const response = await comments.POST(
    post({ body: "Thanks", replyTo: "c1" }),
    params,
  );
  expect(response.status).toBe(201);
  expect(mocks.addComment).toHaveBeenCalledWith("prod1", "u1", "Thanks", "c1");
  expect((await response.json()).comment.parentId).toBe("c1");
  expect(
    (await comments.POST(post({ body: "x", replyTo: "../bad" }), params))
      .status,
  ).toBe(400);
  mocks.addComment.mockResolvedValue({ ok: false, reason: "parent_not_found" });
  expect(
    (await comments.POST(post({ body: "x", replyTo: "gone" }), params)).status,
  ).toBe(404);
});

it("shows notifications only to their signed-in owner", async () => {
  mocks.listNotifications.mockResolvedValue({ unread: 2, items: [] });
  const request = new Request("http://localhost/api/notifications");
  expect(await (await notifications.GET(request)).json()).toEqual({
    unread: 2,
    items: [],
  });
  expect(mocks.listNotifications).toHaveBeenCalledWith("u1");
  mocks.markNotificationsRead.mockResolvedValue(2);
  expect(await (await markRead.POST(request)).json()).toEqual({ marked: 2 });
  expect(mocks.markNotificationsRead).toHaveBeenCalledWith("u1");
  mocks.session.mockResolvedValue(null);
  expect((await notifications.GET(request)).status).toBe(401);
  expect((await markRead.POST(request)).status).toBe(401);
});
