-- AlterTable
ALTER TABLE "lms_email_preference" ADD COLUMN     "digest" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "lms_product_launch" ADD COLUMN     "editedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "lms_product_report" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "lms_product_report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lms_product_stat" (
    "productId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "lms_product_stat_pkey" PRIMARY KEY ("productId","day")
);

-- CreateIndex
CREATE INDEX "lms_product_report_status_createdAt_idx" ON "lms_product_report"("status", "createdAt");

-- CreateIndex
CREATE INDEX "lms_product_report_reporterId_createdAt_idx" ON "lms_product_report"("reporterId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "lms_product_report_reporterId_targetType_targetId_key" ON "lms_product_report"("reporterId", "targetType", "targetId");

-- AddForeignKey
ALTER TABLE "lms_product_report" ADD CONSTRAINT "lms_product_report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_product_report" ADD CONSTRAINT "lms_product_report_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_product_stat" ADD CONSTRAINT "lms_product_stat_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

