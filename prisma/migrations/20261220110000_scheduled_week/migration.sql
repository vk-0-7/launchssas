-- AlterTable
ALTER TABLE "lms_product_launch" ADD COLUMN "scheduledWeek" TIMESTAMP(3);

-- Upcoming launches are found by kind and start time.
CREATE INDEX IF NOT EXISTS "lms_catalog_listing_kind_launchedAt_idx" ON "lms_catalog_listing"("kind", "launchedAt");
