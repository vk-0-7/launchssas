-- CreateTable
CREATE TABLE "lms_email_notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "lms_email_notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lms_email_preference" (
    "userId" TEXT NOT NULL,
    "comments" BOOLEAN NOT NULL DEFAULT true,
    "milestones" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_email_preference_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "lms_email_notification_dedupeKey_key" ON "lms_email_notification"("dedupeKey");

-- CreateIndex
CREATE INDEX "lms_email_notification_status_createdAt_idx" ON "lms_email_notification"("status", "createdAt");

-- CreateIndex
CREATE INDEX "lms_email_notification_userId_kind_createdAt_idx" ON "lms_email_notification"("userId", "kind", "createdAt");

-- AddForeignKey
ALTER TABLE "lms_email_notification" ADD CONSTRAINT "lms_email_notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_email_notification" ADD CONSTRAINT "lms_email_notification_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_email_preference" ADD CONSTRAINT "lms_email_preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

