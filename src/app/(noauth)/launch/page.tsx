import { permanentRedirect } from "next/navigation";

export default async function LegacyLaunch({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const { preview } = await searchParams;
  permanentRedirect(
    "/dashboard/product/new" + (preview === "1" ? "?preview=1" : ""),
  );
}
