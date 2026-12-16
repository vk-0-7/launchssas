CREATE TABLE IF NOT EXISTS "lms_product_launch" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL,
  "website" TEXT NOT NULL, "name" TEXT NOT NULL,
  "tagline" TEXT NOT NULL, "details" JSONB NOT NULL,
  "logo" TEXT NOT NULL, "gallery" TEXT[] NOT NULL,
  "plan" TEXT NOT NULL, "homepageAd" BOOLEAN NOT NULL DEFAULT false,
  "total" INTEGER NOT NULL, "checkoutId" TEXT UNIQUE, "eventId" TEXT UNIQUE,
  "published" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "lms_product_launch_userId_createdAt_idx" ON "lms_product_launch" ("userId","createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "lms_product_launch_live_site" ON "lms_product_launch" ("website") WHERE "published";
