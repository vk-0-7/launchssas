"use client";
import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  RiChat1Line,
  RiDeleteBinLine,
  RiFlagLine,
  RiReplyLine,
} from "react-icons/ri";
import { authClient } from "~/lib/auth-client";
import { displayName } from "~/lib/display-name";
import { ReportDialog, type ReportTarget } from "./ReportDialog";
import { signInHere } from "./UpvoteButton";

export type PublicComment = {
  id: string;
  body: string;
  createdAt: string;
  parentId: string | null;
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
  if (author.image && /^(https:\/\/|\/api\/makers\/)/.test(author.image))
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

function CommentForm({
  id,
  placeholder,
  submitLabel,
  autoFocus = false,
  onSubmit,
  onCancel,
}: {
  id: string;
  placeholder: string;
  submitLabel: string;
  autoFocus?: boolean;
  onSubmit: (body: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus) field.current?.focus();
  }, [autoFocus]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    if (await onSubmit(body)) setBody("");
    setBusy(false);
  }
  return (
    <form className="comment-form" onSubmit={submit}>
      <label htmlFor={id} className="sr-only">
        {submitLabel === "Reply" ? "Your reply" : "Your comment"}
      </label>
      <textarea
        id={id}
        ref={field}
        value={body}
        maxLength={MAX}
        rows={submitLabel === "Reply" ? 2 : 3}
        placeholder={placeholder}
        onChange={(event) => setBody(event.target.value)}
      />
      <div>
        <small>
          {body.length}/{MAX}
        </small>
        <span>
          {onCancel && (
            <button type="button" className="comment-cancel" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="submit" disabled={busy || !body.trim()}>
            {busy ? "Posting…" : submitLabel}
          </button>
        </span>
      </div>
    </form>
  );
}

export function ProductComments({
  productId,
  makerId,
  makerIds = [makerId],
  initial,
  open,
}: {
  productId: string;
  /** The owner, who can remove comments. */
  makerId: string;
  /** Everyone shown with a Maker badge: the owner and co-makers. */
  makerIds?: string[];
  initial: PublicComment[];
  /** False while the launch isn't public yet. */
  open: boolean;
}) {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id;
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const [comments, setComments] = useState(initial);
  const [replyTo, setReplyTo] = useState<PublicComment | null>(null);
  const [error, setError] = useState("");

  // Scroll to a comment linked from a notification (#comment-<id>).
  useEffect(() => {
    const target = window.location.hash.startsWith("#comment-")
      ? document.getElementById(window.location.hash.slice(1))
      : null;
    target?.scrollIntoView({ block: "center" });
  }, []);

  async function post(body: string, parent?: PublicComment) {
    setError("");
    try {
      const response = await fetch(`/api/products/${productId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, replyTo: parent?.id }),
      });
      if (response.status === 401) {
        window.location.assign(
          signInHere(parent ? `#comment-${parent.id}` : "#comments"),
        );
        return false;
      }
      const result = (await response.json()) as {
        comment?: PublicComment;
        error?: string;
      };
      if (!response.ok || !result.comment)
        throw new Error(result.error ?? "Your comment couldn’t be posted.");
      setComments((old) => [...old, result.comment!]);
      setReplyTo(null);
      return true;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Your comment couldn’t be posted.",
      );
      return false;
    }
  }

  async function remove(comment: PublicComment) {
    const replies = comments.filter((c) => c.parentId === comment.id).length;
    if (
      !window.confirm(
        replies
          ? `Delete this comment and its ${replies} ${replies === 1 ? "reply" : "replies"}?`
          : "Delete this comment?",
      )
    )
      return;
    const response = await fetch(
      `/api/products/${productId}/comments/${comment.id}`,
      { method: "DELETE" },
    );
    if (response.ok || response.status === 404)
      setComments((old) =>
        old.filter((c) => c.id !== comment.id && c.parentId !== comment.id),
      );
    else setError("That comment couldn’t be deleted.");
  }

  function startReply(comment: PublicComment) {
    if (!userId) {
      window.location.assign(signInHere(`#comment-${comment.id}`));
      return;
    }
    setReplyTo(comment);
  }

  function Item({ comment }: { comment: PublicComment }) {
    const name = displayName(comment.author.name, "Member");
    return (
      <article className="comment" id={`comment-${comment.id}`}>
        <Avatar author={comment.author} />
        <div>
          <p className="comment-meta">
            <strong>{name}</strong>
            {makerIds.includes(comment.author.id) && (
              <span className="maker-badge">Maker</span>
            )}
            <time dateTime={comment.createdAt}>
              {day.format(new Date(comment.createdAt))}
            </time>
          </p>
          <p className="comment-body">{comment.body}</p>
          {open && !isPending && (
            <button
              type="button"
              className="comment-reply"
              aria-label={`Reply to ${name}`}
              onClick={() => startReply(comment)}
            >
              <RiReplyLine aria-hidden="true" />
              Reply
            </button>
          )}
          {open && !isPending && userId !== comment.author.id && (
            <button
              type="button"
              className="comment-reply comment-report"
              aria-label={`Report comment by ${name}`}
              onClick={() =>
                userId
                  ? setReporting({ type: "comment", id: comment.id })
                  : window.location.assign(signInHere(`#comment-${comment.id}`))
              }
            >
              <RiFlagLine aria-hidden="true" />
              Report
            </button>
          )}
        </div>
        {userId && (userId === comment.author.id || userId === makerId) && (
          <button
            className="comment-delete"
            aria-label="Delete comment"
            onClick={() => void remove(comment)}
          >
            <RiDeleteBinLine />
          </button>
        )}
      </article>
    );
  }

  const threads = comments.filter((comment) => !comment.parentId);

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
        <CommentForm
          id="comment-body"
          submitLabel="Comment"
          placeholder={
            makerIds.includes(userId)
              ? "Thank your supporters or share an update…"
              : "What do you think? Ask the maker a question…"
          }
          onSubmit={(body) => post(body)}
        />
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

      {threads.length === 0 ? (
        open && (
          <p className="comments-note">
            No comments yet. Start the conversation.
          </p>
        )
      ) : (
        <ol className="comment-list">
          {threads.map((thread) => {
            const replies = comments.filter((c) => c.parentId === thread.id);
            const replying =
              replyTo &&
              (replyTo.id === thread.id || replyTo.parentId === thread.id);
            return (
              <li key={thread.id} className="comment-thread">
                <Item comment={thread} />
                {(replies.length > 0 || replying) && (
                  <ol className="comment-replies">
                    {replies.map((reply) => (
                      <li key={reply.id}>
                        <Item comment={reply} />
                      </li>
                    ))}
                    {replying && (
                      <li className="reply-form">
                        <p className="replying-to">
                          Replying to{" "}
                          <strong>
                            {displayName(replyTo.author.name, "Member")}
                          </strong>
                        </p>
                        <CommentForm
                          id={`reply-${thread.id}`}
                          submitLabel="Reply"
                          placeholder="Write a reply…"
                          autoFocus
                          onSubmit={(body) => post(body, replyTo)}
                          onCancel={() => setReplyTo(null)}
                        />
                      </li>
                    )}
                  </ol>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <ReportDialog target={reporting} onClose={() => setReporting(null)} />
    </section>
  );
}
