import { PrismaClient } from "@prisma/client";
import { defaultCatalog } from "../src/config/catalog";

const db = new PrismaClient();
const directories = defaultCatalog;

try {
  // Sample directories are replaced. Real ones are refreshed from the config,
  // and any other directory already in the database is left alone.
  const results = await db.$transaction([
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
  const [removed] = results as [{ count: number }];
  console.log(
    `Removed ${removed.count} sample directories, saved ${directories.length} directories.`,
  );
} finally {
  await db.$disconnect();
}
