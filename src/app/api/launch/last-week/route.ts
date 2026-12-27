import { cachedWinners } from "~/server/catalog-cache";
export const revalidate = 3600;

/** The top 3 launches of last week, for the sidebar. Empty if there were none. */
export async function GET() {
  try {
    const [last] = await cachedWinners(1);
    return Response.json(
      (last?.rows ?? []).map(({ id, name, tagline, logo, score }) => ({
        id,
        name,
        tagline,
        logo,
        score,
      })),
    );
  } catch {
    return Response.json([]);
  }
}
