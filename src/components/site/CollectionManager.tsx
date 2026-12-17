"use client";

import Link from "next/link";
import { useState } from "react";

type List = {
  id: string;
  name: string;
  description: string;
  isDefault: boolean;
  public: boolean;
  count: number;
};

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const result = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(result.error ?? "Something went wrong.");
  }
  return res.status === 204 ? null : ((await res.json()) as { id?: string });
}

/** Make, rename, share and delete lists from the dashboard. */
export function CollectionManager({ initial }: { initial: List[] }) {
  const [lists, setLists] = useState(initial);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  const patch = (id: string, change: Partial<List>) =>
    setLists((all) => all.map((l) => (l.id === id ? { ...l, ...change } : l)));

  async function run(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  return (
    <div className="mt-8 grid gap-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          void run(async () => {
            const created = await call("/api/collections", "POST", { name });
            setLists((all) => [
              ...all,
              {
                id: created!.id!,
                name: name.trim(),
                description: "",
                isDefault: false,
                public: false,
                count: 0,
              },
            ]);
            setName("");
          });
        }}
      >
        <input
          aria-label="New list name"
          className="min-w-0 flex-1 rounded-xl border border-[#d9dbe2] bg-white px-3 py-2"
          maxLength={60}
          placeholder="New list, e.g. “AI tools for marketers”"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          className="rounded-xl bg-orange-600 px-4 py-2 text-white disabled:opacity-50"
          disabled={!name.trim()}
        >
          Create
        </button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <ul className="grid gap-3">
        {lists.map((list) => (
          <li
            key={list.id}
            className="grid gap-2 rounded-2xl border border-[#e6e8ee] bg-white p-4"
          >
            <div className="flex flex-wrap items-center gap-3">
              {list.isDefault ? (
                <strong className="px-2 py-1 text-[#232323]">
                  {list.name}
                </strong>
              ) : (
                <input
                  aria-label="List name"
                  className="min-w-0 flex-1 rounded-lg border border-transparent px-2 py-1 font-semibold text-[#232323] hover:border-[#d9dbe2] focus:border-[#d9dbe2]"
                  maxLength={60}
                  defaultValue={list.name}
                  onBlur={(e) => {
                    const value = e.target.value.trim();
                    if (!value || value === list.name) return;
                    void run(async () => {
                      await call(`/api/collections/${list.id}`, "PATCH", {
                        name: value,
                      });
                      patch(list.id, { name: value });
                    });
                  }}
                />
              )}
              <span className="text-sm text-[#5b6272]">
                {list.count} product{list.count === 1 ? "" : "s"}
              </span>
              <Link
                className="ml-auto text-sm text-orange-600"
                href={`/collections/${list.id}`}
              >
                Open ↗
              </Link>
            </div>
            {list.isDefault ? (
              <p className="text-sm text-[#5b6272]">
                Private. The Save button on product pages adds here.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={list.public}
                    onChange={() =>
                      void run(async () => {
                        await call(`/api/collections/${list.id}`, "PATCH", {
                          public: !list.public,
                        });
                        patch(list.id, { public: !list.public });
                      })
                    }
                  />
                  Public (anyone with the link, and search engines)
                </label>
                <button
                  type="button"
                  className="ml-auto text-[#8a91a0] hover:text-red-700"
                  onClick={() => {
                    if (!window.confirm(`Delete “${list.name}”?`)) return;
                    void run(async () => {
                      await call(`/api/collections/${list.id}`, "DELETE");
                      setLists((all) => all.filter((l) => l.id !== list.id));
                    });
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </li>
        ))}
        {!lists.length && (
          <li className="text-[#5b6272]">
            No lists yet. Use Save on a product page to start your Saved list.
          </li>
        )}
      </ul>
    </div>
  );
}
