"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "~/lib/auth";
import { isAdmin } from "~/server/admin";
import { refreshCatalog } from "~/server/catalog-refresh";
import {
  BlogAIError,
  deletePost,
  draftLaunchArticle,
  savePost,
} from "~/server/blog";

async function admin() {
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!isAdmin(user)) notFound();
}

const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

const notice = (path: string, message: string, ok: boolean) =>
  `${path}?notice=${encodeURIComponent(message)}&ok=${ok ? 1 : 0}`;

function refresh(slug?: string) {
  refreshCatalog();
  revalidatePath("/blog");
  if (slug) revalidatePath(`/blog/${slug}`);
}

export type EditorState = {
  error: string;
  /** What was submitted, so React's form reset puts it back. */
  values?: Record<string, string>;
};

/** Returns the error to show in the editor; redirects once saved. */
export async function savePostAction(
  _state: EditorState,
  form: FormData,
): Promise<EditorState> {
  await admin();
  const id = field(form, "id") || undefined;
  const result = await savePost(
    {
      title: field(form, "title"),
      slug: field(form, "slug"),
      description: field(form, "description"),
      body: field(form, "body"),
      coverImage: field(form, "coverImage"),
      productId: field(form, "productId"),
      publish: form.get("publish") === "on",
    },
    id,
  );
  if (!result.ok)
    return {
      error: result.message,
      values: Object.fromEntries(
        [
          "title",
          "slug",
          "description",
          "body",
          "coverImage",
          "productId",
          "publish",
        ].map((key) => [key, field(form, key)]),
      ),
    };
  refresh(result.slug);
  redirect(notice(`/admin/blog/${result.id}`, "Saved.", true));
}

export async function deletePostAction(form: FormData) {
  await admin();
  await deletePost(field(form, "id"));
  refresh();
  redirect(notice("/admin/blog", "Post deleted.", true));
}

export async function draftArticleAction(form: FormData) {
  await admin();
  let result: Awaited<ReturnType<typeof draftLaunchArticle>>;
  try {
    result = await draftLaunchArticle(field(form, "productId"));
  } catch (error) {
    redirect(
      notice(
        "/admin/blog",
        error instanceof BlogAIError
          ? error.message
          : "The draft could not be written.",
        false,
      ),
    );
  }
  if (!result.ok) redirect(notice("/admin/blog", result.message, false));
  redirect(
    notice(
      `/admin/blog/${result.id}`,
      "Draft written. Review it before publishing.",
      true,
    ),
  );
}
