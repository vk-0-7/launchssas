-- AlterTable
ALTER TABLE "lms_email_notification" ADD COLUMN     "claimedAt" TIMESTAMP(3),
ADD COLUMN     "toEmail" TEXT,
ALTER COLUMN "userId" DROP NOT NULL,
ALTER COLUMN "productId" DROP NOT NULL;


-- Every email needs a recipient: an account or a plain address.
ALTER TABLE "lms_email_notification" ADD CONSTRAINT "lms_email_notification_recipient" CHECK ("userId" IS NOT NULL OR "toEmail" IS NOT NULL);
