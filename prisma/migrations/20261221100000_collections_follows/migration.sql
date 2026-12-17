-- CreateTable
CREATE TABLE "lms_collection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "public" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lms_collection_item" (
    "collectionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lms_collection_item_pkey" PRIMARY KEY ("collectionId","productId")
);

-- CreateTable
CREATE TABLE "lms_maker_follow" (
    "followerId" TEXT NOT NULL,
    "makerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lms_maker_follow_pkey" PRIMARY KEY ("followerId","makerId")
);

-- CreateIndex
CREATE INDEX "lms_collection_userId_createdAt_idx" ON "lms_collection"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "lms_collection_item_productId_idx" ON "lms_collection_item"("productId");

-- CreateIndex
CREATE INDEX "lms_maker_follow_makerId_idx" ON "lms_maker_follow"("makerId");

-- AddForeignKey
ALTER TABLE "lms_collection" ADD CONSTRAINT "lms_collection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_collection_item" ADD CONSTRAINT "lms_collection_item_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "lms_collection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_collection_item" ADD CONSTRAINT "lms_collection_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_maker_follow" ADD CONSTRAINT "lms_maker_follow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_maker_follow" ADD CONSTRAINT "lms_maker_follow_makerId_fkey" FOREIGN KEY ("makerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One "Saved" list per person (the Save button upserts it).
CREATE UNIQUE INDEX "lms_collection_one_default" ON "lms_collection"("userId") WHERE "isDefault";
