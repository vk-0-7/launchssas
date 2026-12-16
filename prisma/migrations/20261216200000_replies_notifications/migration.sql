-- AlterTable
ALTER TABLE "lms_product_comment" ADD COLUMN     "parentId" TEXT;

-- CreateTable
CREATE TABLE "lms_notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "commentId" TEXT,
    "type" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lms_notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lms_notification_dedupeKey_key" ON "lms_notification"("dedupeKey");

-- CreateIndex
CREATE INDEX "lms_notification_userId_createdAt_idx" ON "lms_notification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "lms_notification_userId_readAt_idx" ON "lms_notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "lms_product_comment_parentId_idx" ON "lms_product_comment"("parentId");

-- AddForeignKey
ALTER TABLE "lms_product_comment" ADD CONSTRAINT "lms_product_comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "lms_product_comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_notification" ADD CONSTRAINT "lms_notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_notification" ADD CONSTRAINT "lms_notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_notification" ADD CONSTRAINT "lms_notification_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_notification" ADD CONSTRAINT "lms_notification_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "lms_product_comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

