-- AlterTable
ALTER TABLE "lms_catalog_listing" ADD COLUMN     "comments" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "lms_product_vote" (
    "productId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lms_product_vote_pkey" PRIMARY KEY ("productId","userId")
);

-- CreateTable
CREATE TABLE "lms_product_comment" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lms_product_comment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lms_product_vote_userId_createdAt_idx" ON "lms_product_vote"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "lms_product_comment_productId_createdAt_idx" ON "lms_product_comment"("productId", "createdAt");

-- CreateIndex
CREATE INDEX "lms_product_comment_userId_createdAt_idx" ON "lms_product_comment"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "lms_product_vote" ADD CONSTRAINT "lms_product_vote_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_product_vote" ADD CONSTRAINT "lms_product_vote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_product_comment" ADD CONSTRAINT "lms_product_comment_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_product_comment" ADD CONSTRAINT "lms_product_comment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

