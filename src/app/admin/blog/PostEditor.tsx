"use client";
import { useActionState } from "react";
import { savePostAction } from "./actions";

export type EditablePost = {
  id: string;
  title: string;
  slug: string;
  description: string;
  body: string;
  coverImage: string;
  productId: string;
  published: boolean;
};

export function PostEditor({ post }: { post?: EditablePost }) {
  const [state, action, pending] = useActionState(savePostAction, {
    error: "",
  });
  // After a failed save, show what was typed rather than the stored post.
  const typed = state.values;
  const value = (key: Exclude<keyof EditablePost, "id" | "published">) =>
    typed ? typed[key] : post?.[key];
  return (
    <form action={action} className="admin-editor">
      {post ? <input type="hidden" name="id" value={post.id} /> : null}
      {state.error ? (
        <p className="admin-notice error" role="alert">
          {state.error}
        </p>
      ) : null}
      <label>
        <span>Title</span>
        <input
          name="title"
          defaultValue={value("title")}
          maxLength={140}
          required
        />
      </label>
      <div className="admin-editor-row">
        <label>
          <span>URL slug (blank: from the title)</span>
          <input name="slug" defaultValue={value("slug")} maxLength={80} />
        </label>
        <label>
          <span>Launch product ID (launch articles)</span>
          <input
            name="productId"
            defaultValue={value("productId")}
            maxLength={40}
          />
        </label>
      </div>
      <label>
        <span>Meta description (20–300 characters, shown on /blog)</span>
        <textarea
          name="description"
          rows={2}
          defaultValue={value("description")}
          maxLength={300}
          required
        />
      </label>
      <label>
        <span>Cover image URL (https, optional)</span>
        <input name="coverImage" defaultValue={value("coverImage")} />
      </label>
      <label>
        <span>
          Article (Markdown: ## headings, - lists, **bold**, [links](https://…),
          ![alt](https://image))
        </span>
        <textarea
          name="body"
          rows={28}
          defaultValue={value("body")}
          required
          className="admin-editor-body"
        />
      </label>
      <div className="admin-editor-actions">
        <label className="admin-editor-check">
          <input
            type="checkbox"
            name="publish"
            defaultChecked={typed ? typed.publish === "on" : post?.published}
          />
          Published
        </label>
        <button
          type="submit"
          className="admin-button primary"
          disabled={pending}
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
