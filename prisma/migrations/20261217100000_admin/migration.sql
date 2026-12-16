-- AlterTable
ALTER TABLE "lms_directory_submission" ADD COLUMN     "handledAt" TIMESTAMP(3),
ADD COLUMN     "note" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'new';

-- AlterTable
ALTER TABLE "lms_product_launch" ADD COLUMN     "paymentId" TEXT,
ADD COLUMN     "refundId" TEXT;

-- CreateTable
CREATE TABLE "lms_admin_action" (
    "id" TEXT NOT NULL,
    "adminId" TEXT,
    "action" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lms_admin_action_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lms_admin_action_createdAt_idx" ON "lms_admin_action"("createdAt");

-- CreateIndex
CREATE INDEX "lms_directory_submission_status_createdAt_idx" ON "lms_directory_submission"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "lms_admin_action" ADD CONSTRAINT "lms_admin_action_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

