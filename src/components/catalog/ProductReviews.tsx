"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RiDeleteBinLine, RiStarFill, RiStarLine } from "react-icons/ri";
import { displayName } from "~/lib/display-name";

export type PublicReview = {
  id: string;
  rating: number;
  body: string;
  makerReply: string | null;
  createdAt: string;
  edited: boolean;
  author: { id: string; name: string | null };
};

const day = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function Stars({
  rating,
  size = 16,
}: {
  rating: number;
  size?: number;
}) {
  return (
    <span className="stars" aria-label={`${rating} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((n) =>
        n <= Math.round(rating) ? (
          <RiStarFill key={n} size={size} aria-hidden="true" />
        ) : (
          <RiStarLine key={n} size={size} aria-hidden="true" />
        ),
      )}
    </span>
  );
}

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.ok) return;
  const result = (await res.json().catch(() => ({}))) as { error?: string };
  throw new Error(result.error ?? "Something went wrong. Try again.");
}

function ReplyBox({
  productId,
  review,
}: {
  productId: string;
  review: PublicReview;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(review.makerReply ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open)
    return (
      <button
        type="button"
        className="review-action"
        onClick={() => setOpen(true)}
      >
        {review.makerReply ? "Edit your answer" : "Answer"}
      </button>
    );
  return (
    <form
      className="review-reply-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await send(
            `/api/products/${productId}/reviews/${review.id}`,
            "PATCH",
            {
              reply: text,
            },
          );
          setOpen(false);
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Couldn’t save.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <textarea
        aria-label="Your answer"
        maxLength={600}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Thank the reviewer or answer their point"
      />
      <div>
        <button disabled={busy}>{busy ? "Saving…" : "Save answer"}</button>
        <button
          type="button"
          className="review-action"
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    </form>
  );
}

/**
 * Ratings and reviews on a product page: the summary, the viewer's own
 * review form, and the list. The maker answers reviews; authors and admins
 * delete them.
 */
export function ProductReviews({
  productId,
  name,
  open,
  viewer,
  summary,
  reviews,
}: {
  productId: string;
  name: string;
  /** False while the launch is upcoming or not public. */
  open: boolean;
  viewer: { id: string; isMaker: boolean; isAdmin: boolean } | null;
  summary: { count: number; average: number; counts: number[] };
  reviews: PublicReview[];
}) {
  const router = useRouter();
  const mine = viewer
    ? reviews.find((r) => r.author.id === viewer.id)
    : undefined;
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [body, setBody] = useState(mine?.body ?? "");
  const [editing, setEditing] = useState(!mine);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) return setError("Pick a rating from 1 to 5 stars.");
    if (body.trim().length < 20)
      return setError("Write at least 20 characters about your experience.");
    setBusy(true);
    setError("");
    try {
      await send(`/api/products/${productId}/reviews`, "POST", {
        rating,
        body,
      });
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Couldn’t save your review.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this review?")) return;
    try {
      await send(`/api/products/${productId}/reviews/${id}`, "DELETE");
      if (id === mine?.id) {
        setRating(0);
        setBody("");
        setEditing(true);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t delete it.");
    }
  }

  return (
    <section
      className="product-reviews"
      id="reviews"
      aria-labelledby="reviews-title"
    >
      <h2 id="reviews-title">
        Reviews <span>{summary.count}</span>
      </h2>
      {summary.count > 0 && (
        <div className="review-summary">
          <div>
            <strong>{summary.average.toFixed(1)}</strong>
            <Stars rating={summary.average} />
            <small>
              {summary.count} review{summary.count === 1 ? "" : "s"}
            </small>
          </div>
          <ol aria-label="Ratings">
            {[5, 4, 3, 2, 1].map((stars) => {
              const n = summary.counts[stars - 1] ?? 0;
              return (
                <li key={stars}>
                  <span>{stars}★</span>
                  <span className="review-bar">
                    <span style={{ width: `${(n / summary.count) * 100}%` }} />
                  </span>
                  <span>{n}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {!open ? (
        <p className="comments-note">Reviews open when {name} goes live.</p>
      ) : !viewer ? (
        <a
          className="comment-sign-in"
          href={
            "/sign-in?returnTo=" +
            encodeURIComponent(`/products/${productId}#reviews`)
          }
        >
          Sign in to review {name}
        </a>
      ) : viewer.isMaker ? (
        <p className="comments-note">
          You can’t review your own launch, but you can answer reviews below.
        </p>
      ) : editing ? (
        <form className="review-form" onSubmit={save}>
          <fieldset>
            <legend>Your rating</legend>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
                aria-pressed={rating === n}
                className={n <= rating ? "on" : undefined}
                onClick={() => {
                  setRating(n);
                  setError("");
                }}
              >
                {n <= rating ? <RiStarFill /> : <RiStarLine />}
              </button>
            ))}
          </fieldset>
          <textarea
            aria-label="Your review"
            maxLength={1000}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setError("");
            }}
            placeholder={`What did you use ${name} for? What worked, what didn’t?`}
          />
          <div>
            <small>{body.trim().length}/1000 · at least 20</small>
            {mine && (
              <button
                type="button"
                className="review-action"
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>
            )}
            <button disabled={busy}>
              {busy ? "Saving…" : mine ? "Update review" : "Post review"}
            </button>
          </div>
          {error && (
            <p className="comment-error" role="alert">
              {error}
            </p>
          )}
        </form>
      ) : (
        <p className="comments-note">
          Thanks for your review.{" "}
          <button
            type="button"
            className="review-action"
            onClick={() => setEditing(true)}
          >
            Edit it
          </button>
        </p>
      )}

      {reviews.length > 0 && (
        <ul className="review-list">
          {reviews.map((review) => (
            <li key={review.id} id={`review-${review.id}`}>
              <div className="review-head">
                <Stars rating={review.rating} size={14} />
                <strong>{displayName(review.author.name, "A user")}</strong>
                <small>
                  {day.format(new Date(review.createdAt))}
                  {review.edited ? " · edited" : ""}
                </small>
                {viewer &&
                  (viewer.id === review.author.id || viewer.isAdmin) && (
                    <button
                      type="button"
                      className="review-delete"
                      aria-label="Delete review"
                      onClick={() => void remove(review.id)}
                    >
                      <RiDeleteBinLine aria-hidden="true" />
                    </button>
                  )}
              </div>
              <p>{review.body}</p>
              {review.makerReply && (
                <blockquote>
                  <strong>Maker’s answer</strong>
                  {review.makerReply}
                </blockquote>
              )}
              {viewer?.isMaker && (
                <ReplyBox productId={productId} review={review} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
