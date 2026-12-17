-- CreateTable
CREATE TABLE "lms_product_deal" (
    "productId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "code" TEXT,
    "url" TEXT,
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_product_deal_pkey" PRIMARY KEY ("productId")
);

-- CreateIndex
CREATE INDEX "lms_product_deal_endsAt_idx" ON "lms_product_deal"("endsAt");

-- AddForeignKey
ALTER TABLE "lms_product_deal" ADD CONSTRAINT "lms_product_deal_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
