import type { CatalogListing } from "@prisma/client";
import { directoryCatalog } from "./directories";

// The real directory catalog. Seeds the database and stands in for it when it
// is unavailable. Products only ever come from real launches.
export const defaultCatalog: CatalogListing[] = directoryCatalog;
