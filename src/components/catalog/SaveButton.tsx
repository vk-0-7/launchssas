"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  RiArrowDownSLine,
  RiBookmarkFill,
  RiBookmarkLine,
  RiLockLine,
} from "react-icons/ri";

type List = {
  id: string;
  name: string;
  isDefault: boolean;
  public: boolean;
  has: boolean;
};

async function put(listId: string, productId: string, on: boolean) {
  const res = await fetch(`/api/collections/${listId}/items`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ productId, on }),
  });
  if (!res.ok) {
    const result = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(result.error ?? "Couldn’t save.");
  }
}

/**
 * Save to the "Saved" list in one click; the arrow opens every list with a
 * checkbox and a field to start a new one.
 */
export function SaveButton({
  productId,
  signedIn,
  saved,
}: {
  productId: string;
  signedIn: boolean;
  saved: boolean;
}) {
  const [isSaved, setSaved] = useState(saved);
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<List[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !box.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function load() {
    const res = await fetch(`/api/collections?productId=${productId}`);
    if (res.ok)
      setLists(((await res.json()) as { collections: List[] }).collections);
  }

  async function toggleSaved() {
    const next = !isSaved;
    setSaved(next);
    setError("");
    try {
      await put("saved", productId, next);
      if (lists) await load();
    } catch (e) {
      setSaved(!next);
      setError(e instanceof Error ? e.message : "Couldn’t save.");
    }
  }

  async function toggle(list: List) {
    setError("");
    setLists(
      (all) =>
        all?.map((l) => (l.id === list.id ? { ...l, has: !l.has } : l)) ?? null,
    );
    try {
      await put(list.id, productId, !list.has);
      if (list.isDefault) setSaved(!list.has);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save.");
      await load();
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError("");
    const res = await fetch("/api/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, productId }),
    });
    if (!res.ok) {
      const result = (await res.json().catch(() => ({}))) as { error?: string };
      return setError(result.error ?? "Couldn’t make the list.");
    }
    setName("");
    await load();
  }

  if (!signedIn)
    return (
      <Link
        className="product-save"
        href={
          "/sign-in?returnTo=" + encodeURIComponent(`/products/${productId}`)
        }
      >
        <RiBookmarkLine aria-hidden="true" /> Save
      </Link>
    );

  return (
    <div className="product-save-group" ref={box}>
      <button
        type="button"
        className="product-save"
        aria-pressed={isSaved}
        onClick={() => void toggleSaved()}
      >
        {isSaved ? (
          <RiBookmarkFill aria-hidden="true" />
        ) : (
          <RiBookmarkLine aria-hidden="true" />
        )}
        {isSaved ? "Saved" : "Save"}
      </button>
      <button
        type="button"
        className="product-save-more"
        aria-label="Add to a list"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          if (!open) void load();
        }}
      >
        <RiArrowDownSLine aria-hidden="true" />
      </button>
      {open && (
        <div className="save-menu" role="dialog" aria-label="Add to a list">
          {!lists ? (
            <p>Loading…</p>
          ) : (
            <ul>
              {lists.map((list) => (
                <li key={list.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={list.has}
                      onChange={() => void toggle(list)}
                    />
                    <span>{list.name}</span>
                    {!list.public && <RiLockLine aria-label="Private" />}
                  </label>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={(e) => void create(e)}>
            <input
              aria-label="New list name"
              maxLength={60}
              placeholder="New list…"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button disabled={!name.trim()}>Add</button>
          </form>
          <Link href="/dashboard/collections">Manage lists</Link>
        </div>
      )}
      {error && (
        <p className="save-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
