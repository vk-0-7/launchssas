-- Emails about the directory submission service (see src/server/directory-offers.ts).
ALTER TABLE "lms_email_preference" ADD COLUMN "offers" BOOLEAN NOT NULL DEFAULT true;
