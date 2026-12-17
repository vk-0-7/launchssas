-- CreateTable
CREATE TABLE "lms_product_review" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "makerReply" TEXT,
    "repliedAt" TIMESTAMP(3),
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_product_review_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "lms_product_review_rating_check" CHECK ("rating" BETWEEN 1 AND 5)
);

-- CreateIndex
CREATE INDEX "lms_product_review_productId_createdAt_idx" ON "lms_product_review"("productId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "lms_product_review_productId_userId_key" ON "lms_product_review"("productId", "userId");

-- AddForeignKey
ALTER TABLE "lms_product_review" ADD CONSTRAINT "lms_product_review_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_product_review" ADD CONSTRAINT "lms_product_review_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
