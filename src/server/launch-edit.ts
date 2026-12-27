import type { z } from "zod";
import { launchSchema } from "~/lib/launch";
import { db } from "~/server/db";
import { normalizeLaunchImage } from "~/server/launch-images";
import { refreshCatalog } from "~/server/catalog-refresh";

/** What a maker can change after launching. The website and plan are fixed. */
export const launchEditSchema = launchSchema.pick({
  name: true,
  tagline: true,
  logo: true,
  gallery: true,
  details: true,
});
export type LaunchEdit = z.infer<typeof launchEditSchema>;

export type EditResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "locked" | "bad_image" };

/**
 * Saves the maker's changes to their launch and its homepage listing.
 * Unchanged images are kept as stored; new ones are re-encoded.
 */
export async function editLaunch(
  id: string,
  userId: string,
  input: LaunchEdit,
): Promise<EditResult> {
  const launch = await db.productLaunch.findFirst({
    where: { id, userId },
    select: { logo: true, gallery: true, issue: true },
  });
  if (!launch) return { ok: false, reason: "not_found" };
  if (launch.issue === "refunded") return { ok: false, reason: "locked" };
  let logo: string;
  let gallery: string[];
  try {
    logo =
      input.logo === launch.logo
        ? launch.logo
        : await normalizeLaunchImage(input.logo, true);
    gallery = [];
    for (const image of input.gallery)
      gallery.push(
        launch.gallery.includes(image)
          ? image
          : await normalizeLaunchImage(image, false),
      );
  } catch {
    return { ok: false, reason: "bad_image" };
  }
  await db.$transaction([
    db.productLaunch.update({
      where: { id },
      data: {
        name: input.name,
        tagline: input.tagline,
        logo,
        gallery,
        details: input.details,
        editedAt: new Date(),
      },
    }),
    // The homepage listing mirrors these fields (hidden launches included).
    db.catalogListing.updateMany({
      where: { slug: id },
      data: {
        name: input.name,
        description: input.tagline,
        category: input.details.category || "Other",
        pricing: input.details.pricing || null,
        icon: logo,
      },
    }),
  ]);
  refreshCatalog();
  return { ok: true };
}
