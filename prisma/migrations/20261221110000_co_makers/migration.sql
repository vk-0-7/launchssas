-- CreateTable
CREATE TABLE "lms_product_co_maker" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "userId" TEXT,
    "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),

    CONSTRAINT "lms_product_co_maker_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lms_product_co_maker_email_idx" ON "lms_product_co_maker"("email");

-- CreateIndex
CREATE INDEX "lms_product_co_maker_userId_idx" ON "lms_product_co_maker"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "lms_product_co_maker_productId_email_key" ON "lms_product_co_maker"("productId", "email");

-- AddForeignKey
ALTER TABLE "lms_product_co_maker" ADD CONSTRAINT "lms_product_co_maker_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_product_co_maker" ADD CONSTRAINT "lms_product_co_maker_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

