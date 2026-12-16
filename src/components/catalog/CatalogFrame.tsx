"use client";

import "~/styles/catalog.css";

import type { CatalogListing } from "@prisma/client";
import Image from "next/image";
import {
  Box,
  ChartNoAxesColumn,
  Code2,
  FileText,
  Image as ImageIcon,
  Layers3,
  Leaf,
  Orbit,
  Rocket,
  Send,
  Shapes,
  Sparkles,
  Sun,
  Users,
} from "lucide-react";
const icons = {
  box: Box,
  chart: ChartNoAxesColumn,
  code: Code2,
  file: FileText,
  image: ImageIcon,
  layers: Layers3,
  leaf: Leaf,
  orbit: Orbit,
  rocket: Rocket,
  send: Send,
  shapes: Shapes,
  sparkles: Sparkles,
  sun: Sun,
  users: Users,
};

export function ListingIcon({
  listing,
}: {
  listing: Pick<CatalogListing, "icon" | "tone">;
}) {
  if (listing.icon.startsWith("/"))
    return (
      <span className="catalog-listing-icon" data-logo>
        <Image src={listing.icon} alt="" width={48} height={48} unoptimized />
      </span>
    );
  const Icon = icons[listing.icon as keyof typeof icons] ?? Box;
  return (
    <span className="catalog-listing-icon" data-tone={listing.tone}>
      <Icon size={22} aria-hidden="true" />
    </span>
  );
}
