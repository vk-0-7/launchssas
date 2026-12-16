import type { CatalogListing } from "@prisma/client";
import { directoryCatalog } from "./directories";

const products = [
  [
    "orbital",
    "Orbital",
    "A calm workspace for notes, tasks, and the things in between.",
    "Productivity",
    "orbit",
    "violet",
    128,
  ],
  [
    "forma",
    "Forma",
    "Turn product ideas into clickable prototypes in minutes.",
    "Design",
    "shapes",
    "peach",
    96,
  ],
  [
    "stackline",
    "Stackline",
    "A single timeline for the deploys, alerts, and changes across your stack.",
    "Developer Tools",
    "layers",
    "mint",
    74,
  ],
  [
    "daymark",
    "Daymark",
    "An intentional daily planner for people with too many tabs open.",
    "Productivity",
    "sun",
    "yellow",
    63,
  ],
  [
    "relay",
    "Relay",
    "Share product updates with your customers as soon as they ship.",
    "Marketing",
    "send",
    "blue",
    51,
  ],
  [
    "papertrail",
    "Papertrail",
    "Collect feedback, find the patterns, and decide what to build next.",
    "Analytics",
    "file",
    "rose",
    39,
  ],
  [
    "pixelroom",
    "Pixelroom",
    "A shared moodboard for thoughtful digital teams.",
    "Design",
    "image",
    "violet",
    28,
  ],
  [
    "tallybird",
    "Tallybird",
    "Understand where your first customers came from.",
    "Analytics",
    "chart",
    "mint",
    17,
  ],
] as const;

// Sample products plus the real directory catalog. Seeds the database and
// stands in for it when it is unavailable.
export const defaultCatalog: CatalogListing[] = [
  ...products.map(
    ([slug, name, description, category, icon, tone, score], index) => ({
      slug,
      kind: "product",
      name,
      website: `https://${slug}.example`,
      description,
      category,
      icon,
      tone,
      score,
      pricing: null,
      linkType: null,
      featured: index < 2,
      sample: true,
      launchedAt: null,
      comments: 0,
    }),
  ),
  ...directoryCatalog,
];
