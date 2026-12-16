-- Launches that need manual follow-up: "checkout_failed" or "duplicate_after_payment".
ALTER TABLE "lms_product_launch" ADD COLUMN "issue" TEXT;
CREATE INDEX "lms_product_launch_website_createdAt_idx" ON "lms_product_launch"("website", "createdAt");

-- Salted hash of the requester's IP address, used to rate-limit directory requests.
ALTER TABLE "lms_directory_submission" ADD COLUMN "ipHash" TEXT;
CREATE INDEX "lms_directory_submission_ipHash_createdAt_idx" ON "lms_directory_submission"("ipHash", "createdAt");
CREATE INDEX "lms_directory_submission_email_createdAt_idx" ON "lms_directory_submission"("email", "createdAt");
