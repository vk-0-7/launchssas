"use client";
import Image from "next/image";
import { useState, type FormEvent } from "react";
import { RiChat1Line, RiDeleteBinLine } from "react-icons/ri";
import { authClient } from "~/lib/auth-client";
import { displayName } from "~/lib/display-name";
import { signInHere } from "./UpvoteButton";

export type PublicComment = {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; name: string | null; image: string | null };
};

const MAX = 1000;
const day = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function Avatar({ author }: { author: PublicComment["author"] }) {
  if (author.image?.startsWith("https://"))
    return (
      <Image
        className="comment-avatar"
        src={author.image}
        alt=""
        width={34}
        height={34}
        unoptimized
        referrerPolicy="no-referrer"
      />
    );
  return (
    <span className="comment-avatar" aria-hidden="true">
      {(author.name?.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

export function ProductComments({
  productId,
  makerId,
  initial,
  open,
}: {
  productId: string;
  makerId: string;
  initial: PublicComment[];
  /** False while the launch isn't public yet. */
  open: boolean;
}) {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id;
  const [comments, setComments] = useState(initial);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/products/${productId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (response.status === 401)
        return window.location.assign(signInHere("#comments"));
      const result = (await response.json()) as {
        comment?: PublicComment;
        error?: string;
      };
      if (!response.ok || !result.comment)
        throw new Error(result.error ?? "Your comment couldn’t be posted.");
      setComments((old) => [...old, result.comment!]);
      setBody("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Your comment couldn’t be posted.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this comment?")) return;
    const response = await fetch(`/api/products/${productId}/comments/${id}`, {
      method: "DELETE",
    });
    if (response.ok || response.status === 404)
      setComments((old) => old.filter((comment) => comment.id !== id));
    else setError("That comment couldn’t be deleted.");
  }

  return (
    <section
      className="product-comments"
      id="comments"
      aria-labelledby="comments-title"
    >
      <h2 id="comments-title">
        <RiChat1Line aria-hidden="true" />
        Discussion <span>{comments.length}</span>
      </h2>

      {!open ? (
        <p className="comments-note">
          Comments open once this launch is public.
        </p>
      ) : isPending ? null : userId ? (
        <form className="comment-form" onSubmit={submit}>
          <label htmlFor="comment-body" className="sr-only">
            Your comment
          </label>
          <textarea
            id="comment-body"
            value={body}
            maxLength={MAX}
            rows={3}
            placeholder={
              userId === makerId
                ? "Thank your supporters or share an update…"
                : "What do you think? Ask the maker a question…"
            }
            onChange={(event) => setBody(event.target.value)}
          />
          <div>
            <small>
              {body.length}/{MAX}
            </small>
            <button type="submit" disabled={busy || !body.trim()}>
              {busy ? "Posting…" : "Comment"}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="comment-sign-in"
          onClick={() => window.location.assign(signInHere("#comments"))}
        >
          Sign in to join the discussion
        </button>
      )}
      {error && (
        <p className="comment-error" role="alert">
          {error}
        </p>
      )}

      {comments.length === 0 ? (
        open && (
          <p className="comments-note">
            No comments yet. Start the conversation.
          </p>
        )
      ) : (
        <ol className="comment-list">
          {comments.map((comment) => (
            <li key={comment.id}>
              <Avatar author={comment.author} />
              <div>
                <p className="comment-meta">
                  <strong>{displayName(comment.author.name, "Member")}</strong>
                  {comment.author.id === makerId && (
                    <span className="maker-badge">Maker</span>
                  )}
                  <time dateTime={comment.createdAt}>
                    {day.format(new Date(comment.createdAt))}
                  </time>
                </p>
                <p className="comment-body">{comment.body}</p>
              </div>
              {userId &&
                (userId === comment.author.id || userId === makerId) && (
                  <button
                    className="comment-delete"
                    aria-label="Delete comment"
                    onClick={() => void remove(comment.id)}
                  >
                    <RiDeleteBinLine />
                  </button>
                )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
