ALTER TABLE "lms_catalog_listing" ADD COLUMN "launchedAt" TIMESTAMP(3);
UPDATE "lms_catalog_listing" AS c SET "launchedAt" = p."createdAt"
FROM "lms_product_launch" AS p WHERE c."slug" = p."id" AND p."published" = true;
