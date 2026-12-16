-- Additive setup for existing databases. Auth tables are managed separately.
BEGIN;

CREATE TABLE IF NOT EXISTS "lms_catalog_listing" (
    "slug" TEXT PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "website" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "tone" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "pricing" TEXT,
    "linkType" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "sample" BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS "lms_catalog_listing_kind_score_idx"
    ON "lms_catalog_listing" ("kind", "score");

CREATE TABLE IF NOT EXISTS "lms_directory_submission" (
    "id" TEXT PRIMARY KEY,
    "website" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "directorySlug" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lms_directory_submission_website_email_directorySlug_key"
        UNIQUE ("website", "email", "directorySlug")
);

COMMIT;

ALTER TABLE "lms_directory_submission" ADD COLUMN IF NOT EXISTS "ipHash" TEXT;
CREATE INDEX IF NOT EXISTS "lms_directory_submission_ipHash_createdAt_idx" ON "lms_directory_submission" ("ipHash","createdAt");
CREATE INDEX IF NOT EXISTS "lms_directory_submission_email_createdAt_idx" ON "lms_directory_submission" ("email","createdAt");
