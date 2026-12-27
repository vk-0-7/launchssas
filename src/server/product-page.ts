import { categoryFor } from "~/config/categories";
import { readDetails } from "~/lib/launch";
import { articleFor } from "~/server/blog";
import { coMakers } from "~/server/co-makers";
import { db } from "~/server/db";
import { activeDeal } from "~/server/deals";
import { similarRows } from "~/server/listings";
import { relaunchLinks } from "~/server/relaunch";
import { productReviews } from "~/server/reviews";

/**
 * Everything on a product page that doesn't depend on who is looking. The
 * launch may be unpublished: callers check who may see it.
 */
export async function readProductPage(id: string) {
  if (!/^[a-z0-9]{1,40}$/i.test(id)) return null;
  const product = await db.productLaunch.findUnique({ where: { id } });
  if (!product) return null;
  const { category } = readDetails(product.details);
  const [
    listing,
    maker,
    comments,
    similar,
    deal,
    reviews,
    team,
    article,
    relaunched,
  ] = await Promise.all([
    db.catalogListing.findUnique({
      where: { slug: product.id },
      select: { score: true, launchedAt: true, kind: true },
    }),
    db.user.findUnique({
      where: { id: product.userId },
      select: { name: true },
    }),
    db.productComment.findMany({
      where: { productId: product.id },
      orderBy: { createdAt: "asc" },
      take: 500,
      select: {
        id: true,
        body: true,
        createdAt: true,
        parentId: true,
        user: { select: { id: true, name: true, image: true } },
      },
    }),
    category && product.published
      ? similarRows(product.id, categoryFor(category).slug)
      : [],
    product.published && !product.issue ? activeDeal(product.id) : null,
    product.published ? productReviews(product.id) : null,
    coMakers(product.id),
    product.published ? articleFor(product.id) : null,
    product.published
      ? relaunchLinks(product.id)
      : { previous: null, next: null },
  ]);
  return {
    product,
    listing,
    maker,
    comments,
    similar,
    deal,
    reviews,
    team,
    article,
    relaunched,
  };
}
