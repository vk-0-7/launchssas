import { PrismaClient } from "@prisma/client";
import { defaultCatalog } from "../src/config/catalog";

const db = new PrismaClient();
const products = defaultCatalog.filter(({ kind }) => kind === "product");
const directories = defaultCatalog.filter(({ kind }) => kind === "directory");

try {
  // Sample directories are replaced. Real ones are refreshed from the config,
  // and any other directory already in the database is left alone.
  const results = await db.$transaction([
    db.catalogListing.createMany({ data: products, skipDuplicates: true }),
    db.catalogListing.deleteMany({
      where: { kind: "directory", sample: true },
    }),
    ...directories.map((listing) =>
      db.catalogListing.upsert({
        where: { slug: listing.slug },
        create: listing,
        update: listing,
      }),
    ),
  ]);
  const [added, removed] = results as [{ count: number }, { count: number }];
  console.log(
    `Added ${added.count} sample products, removed ${removed.count} sample directories, saved ${directories.length} directories.`,
  );
} finally {
  await db.$disconnect();
}
