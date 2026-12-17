import { z } from "zod";
import { db } from "~/server/db";
import { isUniqueViolation } from "~/server/publish";

/** Lists one person can make, besides "Saved". */
export const MAX_COLLECTIONS = 50;
/** Products one list can hold. */
export const MAX_ITEMS = 500;
const LISTED = ["product", "upcoming-product"];

export const collectionInput = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(280).default(""),
  public: z.boolean().default(false),
});
export const collectionPatch = collectionInput.partial();

/** The person's "Saved" list, made the first time they need it. */
export async function savedCollection(userId: string) {
  const existing = await db.collection.findFirst({
    where: { userId, isDefault: true },
    select: { id: true },
  });
  if (existing) return existing;
  try {
    return await db.collection.create({
      data: { userId, name: "Saved", isDefault: true },
      select: { id: true },
    });
  } catch (error) {
    // Two first saves at once: the other request made it.
    if (!isUniqueViolation(error)) throw error;
    return db.collection.findFirstOrThrow({
      where: { userId, isDefault: true },
      select: { id: true },
    });
  }
}

/** The person's lists, "Saved" first, each saying whether it has `productId`. */
export async function myCollections(userId: string, productId?: string) {
  const lists = await db.collection.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      description: true,
      isDefault: true,
      public: true,
      _count: { select: { items: true } },
      items: productId
        ? { where: { productId }, select: { productId: true } }
        : false,
    },
  });
  return lists.map(({ _count, items, ...list }) => ({
    ...list,
    count: _count.items,
    has: !!items?.length,
  }));
}

export type CollectionResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "full" };

/** Adds a live launch to one of the person's lists, or takes it out. */
export async function setInCollection(
  userId: string,
  collectionId: string, // "saved" means the default list
  productId: string,
  on: boolean,
): Promise<CollectionResult> {
  const list =
    collectionId === "saved"
      ? await savedCollection(userId)
      : await db.collection.findFirst({
          where: { id: collectionId, userId },
          select: { id: true },
        });
  if (!list) return { ok: false, reason: "not_found" };
  if (!on) {
    await db.collectionItem.deleteMany({
      where: { collectionId: list.id, productId },
    });
    return { ok: true };
  }
  const product = await db.productLaunch.findFirst({
    where: { id: productId, published: true },
    select: { id: true },
  });
  if (!product) return { ok: false, reason: "not_found" };
  const count = await db.collectionItem.count({
    where: { collectionId: list.id },
  });
  if (count >= MAX_ITEMS) return { ok: false, reason: "full" };
  await db.collectionItem.createMany({
    data: [{ collectionId: list.id, productId }],
    skipDuplicates: true,
  });
  return { ok: true };
}

/** A new list; returns null when the person already has the most allowed. */
export async function createCollection(
  userId: string,
  input: z.infer<typeof collectionInput>,
) {
  const count = await db.collection.count({
    where: { userId, isDefault: false },
  });
  if (count >= MAX_COLLECTIONS) return null;
  return db.collection.create({
    data: { userId, ...input },
    select: { id: true },
  });
}

/** Renames a list or changes who can see it. "Saved" stays private. */
export async function updateCollection(
  userId: string,
  id: string,
  patch: z.infer<typeof collectionPatch>,
) {
  const { count } = await db.collection.updateMany({
    where: { id, userId, isDefault: false },
    data: patch,
  });
  return count > 0;
}

/** Deletes one of the person's lists ("Saved" can't be deleted). */
export async function deleteCollection(userId: string, id: string) {
  const { count } = await db.collection.deleteMany({
    where: { id, userId, isDefault: false },
  });
  return count > 0;
}

/**
 * A list for its page: public lists for everyone, private ones for their
 * owner only. Shows only launches that are live or upcoming.
 */
export async function loadCollection(id: string, viewerId?: string) {
  if (!/^[a-z0-9]{1,40}$/i.test(id)) return null;
  const list = await db.collection.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      name: true,
      description: true,
      isDefault: true,
      public: true,
      updatedAt: true,
      user: { select: { name: true } },
      items: {
        orderBy: { addedAt: "desc" },
        take: MAX_ITEMS,
        select: { productId: true },
      },
    },
  });
  if (!list || (!list.public && list.userId !== viewerId)) return null;
  const listings = await db.catalogListing.findMany({
    where: {
      slug: { in: list.items.map((item) => item.productId) },
      kind: { in: LISTED },
    },
    select: {
      slug: true,
      name: true,
      description: true,
      icon: true,
      score: true,
      comments: true,
      launchedAt: true,
      featured: true,
      category: true,
    },
  });
  const bySlug = new Map(listings.map((l) => [l.slug, l]));
  return {
    ...list,
    rows: list.items.flatMap((item) => {
      const l = bySlug.get(item.productId);
      return l ? [l] : [];
    }),
  };
}
